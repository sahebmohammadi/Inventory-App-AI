#!/usr/bin/env bash
# Implement ready-for-agent GitHub issues one at a time, each in a fresh headless
# Claude session (the /clear between tickets), pushing after every ticket. Once
# the queue is empty, run a single code review over everything that landed.
#
#   scripts/implement-all.sh              # auto: keep picking the next unblocked ticket
#   scripts/implement-all.sh 3 4 6 5 7    # explicit order
#
# Env: PERMISSION_MODE (default: auto), MAX_TICKETS (default: 20)

set -euo pipefail

PERMISSION_MODE="${PERMISSION_MODE:-auto}"
MAX_TICKETS="${MAX_TICKETS:-20}"

for tool in claude gh git; do
  command -v "$tool" >/dev/null || { echo "error: '$tool' not found on PATH" >&2; exit 1; }
done

cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain)" ]; then
  echo "error: working tree is not clean; commit or stash first" >&2
  exit 1
fi

BRANCH="$(git branch --show-current)"
if [ -z "$BRANCH" ]; then
  echo "error: detached HEAD; check out a branch first" >&2
  exit 1
fi

REPO_OWNER="$(gh repo view --json owner --jq .owner.login)"
REPO_NAME="$(gh repo view --json name --jq .name)"
BASE_SHA="$(git rev-parse HEAD)"
# Logs live inside .git so an agent's `git add -A` can never commit them.
LOG_DIR="$(git rev-parse --absolute-git-dir)/implement-runs/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$LOG_DIR"

DONE=""
STOPPED_ON=""
STOP_REASON=""

log() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

is_done() {
  case " $DONE " in *" $1 "*) return 0 ;; esac
  return 1
}

# Open ready-for-agent issues with no open blockers, oldest first. Issues with
# sub-issues are spec parents, not tickets, so they're skipped.
unblocked_issues() {
  gh api graphql -F owner="$REPO_OWNER" -F name="$REPO_NAME" -f query='
    query($owner: String!, $name: String!) {
      repository(owner: $owner, name: $name) {
        issues(first: 100, states: OPEN, labels: ["ready-for-agent"],
               orderBy: {field: CREATED_AT, direction: ASC}) {
          nodes { number subIssues { totalCount } blockedBy(first: 50) { nodes { state } } }
        }
      }
    }' --jq '.data.repository.issues.nodes[]
      | select(.subIssues.totalCount == 0)
      | select([.blockedBy.nodes[] | select(.state == "OPEN")] | length == 0)
      | .number'
}

next_issue() {
  local n
  for n in $(unblocked_issues); do
    if ! is_done "$n"; then
      echo "$n"
      return
    fi
  done
}

# Prints why an explicitly requested issue can't run yet; prints nothing if it can.
why_not_runnable() {
  gh api graphql -F owner="$REPO_OWNER" -F name="$REPO_NAME" -F number="$1" -f query='
    query($owner: String!, $name: String!, $number: Int!) {
      repository(owner: $owner, name: $name) {
        issue(number: $number) {
          state subIssues { totalCount } blockedBy(first: 50) { nodes { number state } }
        }
      }
    }' --jq '.data.repository.issue
      | if .state != "OPEN" then "issue is \(.state | ascii_downcase)"
        elif .subIssues.totalCount > 0 then "issue is a spec parent, not a ticket"
        else [.blockedBy.nodes[] | select(.state == "OPEN") | "#\(.number)"]
             | if length > 0 then "blocked by open " + join(", ") else empty end
        end'
}

implement_ticket() {
  local n="$1"
  local log_file="$LOG_DIR/issue-$n.md"
  local before
  before="$(git rev-parse HEAD)"

  local prompt
  prompt="$(cat <<EOF
/mattpocock-skills:implement GitHub issue #$n. Read it with \`gh issue view $n\`, including its parent spec issue.

Rules for this unattended run:
- Implement ONLY issue #$n. Do not start any other issue.
- Skip the /code-review step. A single review runs after all tickets are done.
- Typecheck, lint, and run the tests. Commit to the current branch with a conventional commit.
- Do NOT push and do NOT close the issue; the calling script does both.
- If you are blocked, or a decision needs the human (data model, token/cookie contract,
  credential invariant, ledger, or a /shared contract change), stop WITHOUT committing
  and explain why.
- End with a short report: what you built, assumptions, anything ambiguous.
EOF
)"

  log "Issue #$n: fresh session (log: $log_file)"
  if ! claude -p "$prompt" --permission-mode "$PERMISSION_MODE" </dev/null | tee "$log_file"; then
    STOP_REASON="claude session exited with an error"
    return 1
  fi

  if [ "$(git rev-parse HEAD)" = "$before" ]; then
    STOP_REASON="session made no commit (blocked or needs a human decision; see log)"
    return 1
  fi
  if [ -n "$(git status --porcelain)" ]; then
    STOP_REASON="session left uncommitted changes"
    return 1
  fi

  log "Issue #$n: pushing $BRANCH"
  if ! git push -u origin "$BRANCH"; then
    STOP_REASON="git push failed"
    return 1
  fi
  DONE="$DONE $n"

  log "Issue #$n: closing"
  local comment_file="$LOG_DIR/issue-$n-comment.md"
  {
    printf 'Implemented unattended in `%s..%s` on `%s`.\n\n' \
      "$(git rev-parse --short "$before")" "$(git rev-parse --short HEAD)" "$BRANCH"
    head -c 60000 "$log_file"
  } >"$comment_file"
  if ! gh issue comment "$n" --body-file "$comment_file"; then
    STOP_REASON="pushed, but failed to comment on the issue"
    return 1
  fi
  if ! gh issue close "$n"; then
    STOP_REASON="pushed, but failed to close the issue (its dependents stay blocked)"
    return 1
  fi
}

run_one() {
  local n="$1"
  if ! implement_ticket "$n"; then
    STOPPED_ON="$n"
    return 1
  fi
}

count=0
if [ $# -gt 0 ]; then
  for n in "$@"; do
    case "$n" in
      '' | *[!0-9]*) echo "error: '$n' is not an issue number" >&2; exit 1 ;;
    esac
  done
  for n in "$@"; do
    if [ "$count" -ge "$MAX_TICKETS" ]; then
      echo "Reached MAX_TICKETS=$MAX_TICKETS"
      break
    fi
    reason="$(why_not_runnable "$n" 2>&1)" || reason="could not load issue #$n"
    if [ -n "$reason" ]; then
      STOPPED_ON="$n"
      STOP_REASON="$reason"
      break
    fi
    run_one "$n" || break
    count=$((count + 1))
  done
else
  while n="$(next_issue)" && [ -n "$n" ]; do
    if [ "$count" -ge "$MAX_TICKETS" ]; then
      echo "Reached MAX_TICKETS=$MAX_TICKETS"
      break
    fi
    run_one "$n" || break
    count=$((count + 1))
  done
fi

if [ -n "$DONE" ]; then
  issues=""
  for n in $DONE; do issues="$issues #$n"; done
  review_file="$LOG_DIR/code-review.md"
  log "Code review of $BASE_SHA..HEAD (issues:$issues)"
  claude -p "/mattpocock-skills:code-review since $BASE_SHA. The originating issues are:$issues (read them with gh issue view). Report findings only: do not edit files, commit, or push." \
    --permission-mode "$PERMISSION_MODE" </dev/null | tee "$review_file" \
    || echo "warning: code review session failed" >&2
fi

log "Summary"
echo "Branch:       $BRANCH"
echo "Implemented: ${DONE:- none}"
echo "Commits:      $(git rev-parse --short "$BASE_SHA")..$(git rev-parse --short HEAD)"
if [ -n "$DONE" ]; then
  echo "Review:       $review_file"
fi
echo "Logs:         $LOG_DIR"
if [ -n "$STOPPED_ON" ]; then
  echo "Stopped on:   #$STOPPED_ON: $STOP_REASON"
  exit 1
fi
if [ -z "$DONE" ]; then
  echo "No unblocked ready-for-agent issues found."
fi
