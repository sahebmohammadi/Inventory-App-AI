#!/usr/bin/env bash
# Implement ready-for-agent GitHub issues one at a time until the queue is empty.
#
# Workflow:
#   1. Each ticket runs /mattpocock-skills:implement in its own fresh headless
#      Claude session, which ends when the ticket is done (the /clear between
#      tickets). The session implements only that ticket and does no code review.
#   2. After each ticket: push, comment, close — then the next fresh session.
#   3. A ticket is skipped only when it is genuinely blocked: an open blocker
#      issue, or the session itself reports BLOCKED. Any other failure stops the run.
#   4. Once every ticket is done, one more fresh session runs the final code
#      review across all changes made by this run.
#
#   scripts/implement-all.sh              # auto: keep picking the next unblocked ticket
#   scripts/implement-all.sh 3 4 6 5 7    # explicit order (blocked ones are retried after the others)
#
# Env: PERMISSION_MODE (default: auto)

set -euo pipefail

PERMISSION_MODE="${PERMISSION_MODE:-auto}"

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
SKIPPED=""        # "#n: reason" lines, one per genuinely blocked ticket
STOPPED_ON=""
STOP_REASON=""

log() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

in_list() {
  case " $2 " in *" $1 "*) return 0 ;; esac
  return 1
}

is_done() { in_list "$1" "$DONE"; }

SKIPPED_NUMBERS=""
is_skipped() { in_list "$1" "$SKIPPED_NUMBERS"; }

skip_ticket() {
  local n="$1" reason="$2"
  SKIPPED_NUMBERS="$SKIPPED_NUMBERS $n"
  SKIPPED="$SKIPPED#$n: $reason"$'\n'
  log "Issue #$n: skipped (blocked: $reason)"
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
    if ! is_done "$n" && ! is_skipped "$n"; then
      echo "$n"
      return
    fi
  done
}

# Open ready-for-agent tickets still blocked by an open issue once the queue drains.
blocked_issues() {
  gh api graphql -F owner="$REPO_OWNER" -F name="$REPO_NAME" -f query='
    query($owner: String!, $name: String!) {
      repository(owner: $owner, name: $name) {
        issues(first: 100, states: OPEN, labels: ["ready-for-agent"],
               orderBy: {field: CREATED_AT, direction: ASC}) {
          nodes { number subIssues { totalCount } blockedBy(first: 50) { nodes { number state } } }
        }
      }
    }' --jq '.data.repository.issues.nodes[]
      | select(.subIssues.totalCount == 0)
      | [.blockedBy.nodes[] | select(.state == "OPEN") | "#\(.number)"] as $open
      | select($open | length > 0)
      | "\(.number)\t\($open | join(", "))"'
}

# For an explicitly requested issue, prints one of:
#   (nothing)         runnable now
#   BLOCKED <reason>  has an open blocker; may become runnable later in the run
#   INVALID <reason>  closed or a spec parent; never runnable
runnability() {
  gh api graphql -F owner="$REPO_OWNER" -F name="$REPO_NAME" -F number="$1" -f query='
    query($owner: String!, $name: String!, $number: Int!) {
      repository(owner: $owner, name: $name) {
        issue(number: $number) {
          state subIssues { totalCount } blockedBy(first: 50) { nodes { number state } }
        }
      }
    }' --jq '.data.repository.issue
      | if .state != "OPEN" then "INVALID issue is \(.state | ascii_downcase)"
        elif .subIssues.totalCount > 0 then "INVALID issue is a spec parent, not a ticket"
        else [.blockedBy.nodes[] | select(.state == "OPEN") | "#\(.number)"]
             | if length > 0 then "BLOCKED blocked by open " + join(", ") else empty end
        end'
}

# Returns 0 when the ticket landed, 2 when the session reported it genuinely
# blocked (tree left clean, nothing committed), 1 on any other failure.
implement_ticket() {
  local n="$1"
  local log_file="$LOG_DIR/issue-$n.md"
  local before
  before="$(git rev-parse HEAD)"

  local prompt
  prompt="$(cat <<EOF
/mattpocock-skills:implement GitHub issue #$n. Read it with \`gh issue view $n --comments\`, including its parent spec issue.

Rules for this unattended run:
- Implement ONLY issue #$n, and only its scope. Do not start, fix, or refactor anything belonging to another issue.
- Do NOT run /code-review or any other review step. A single final review runs after all tickets are done.
- Typecheck, lint, and run the tests. Commit to the current branch with a conventional commit.
- Do NOT push and do NOT close the issue; the calling script does both.
- Do not change the workflow, and do not skip the ticket unless it is genuinely blocked.
- Genuinely blocked means: you cannot finish without a human decision (data model, token/cookie
  contract, credential invariant, ledger, or a /shared contract change), or the ticket depends on
  work that does not exist yet. In that case: make NO commit, revert your own uncommitted changes
  so the working tree is clean, and make the LAST line of your reply exactly:
  BLOCKED: <one-line reason>
- Otherwise, end with a short report: what you built, assumptions, anything ambiguous.
EOF
)"

  log "Issue #$n: fresh session (log: $log_file)"
  if ! claude -p "$prompt" --permission-mode "$PERMISSION_MODE" </dev/null | tee "$log_file"; then
    STOP_REASON="claude session exited with an error"
    return 1
  fi

  local blocked_line
  blocked_line="$(grep -E '^BLOCKED:' "$log_file" | tail -n 1 || true)"
  local committed=false
  [ "$(git rev-parse HEAD)" != "$before" ] && committed=true

  if [ -n "$blocked_line" ]; then
    if $committed; then
      STOP_REASON="session reported BLOCKED but also committed; review manually"
      return 1
    fi
    if [ -n "$(git status --porcelain)" ]; then
      STOP_REASON="session reported BLOCKED but left uncommitted changes"
      return 1
    fi
    BLOCKED_REASON="${blocked_line#BLOCKED:}"
    BLOCKED_REASON="${BLOCKED_REASON# }"
    gh issue comment "$n" --body "Skipped by the unattended implement run on \`$BRANCH\`: $BLOCKED_REASON" \
      || echo "warning: failed to comment on blocked issue #$n" >&2
    return 2
  fi

  if ! $committed; then
    STOP_REASON="session made no commit and did not report BLOCKED (see log)"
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

# Returns 0 if the ticket landed or was skipped as blocked; 1 stops the run.
run_one() {
  local n="$1" status=0
  BLOCKED_REASON=""
  implement_ticket "$n" || status=$?
  case "$status" in
    0) return 0 ;;
    2) skip_ticket "$n" "$BLOCKED_REASON"; return 0 ;;
    *) STOPPED_ON="$n"; return 1 ;;
  esac
}

if [ $# -gt 0 ]; then
  for n in "$@"; do
    case "$n" in
      '' | *[!0-9]*) echo "error: '$n' is not an issue number" >&2; exit 1 ;;
    esac
  done

  # Walk the list in order; tickets waiting on an open blocker are retried on the
  # next pass, since an earlier ticket in this run may close their blocker.
  pending="$*"
  while [ -n "$pending" ] && [ -z "$STOPPED_ON" ]; do
    progressed=false
    still_pending=""
    waiting_reasons=""
    for n in $pending; do
      state="$(runnability "$n" 2>&1)" || { STOPPED_ON="$n"; STOP_REASON="could not load issue #$n"; break; }
      case "$state" in
        "")
          run_one "$n" || break
          progressed=true
          ;;
        BLOCKED\ *)
          still_pending="$still_pending $n"
          waiting_reasons="$waiting_reasons$n ${state#BLOCKED }"$'\n'
          ;;
        INVALID\ *)
          skip_ticket "$n" "${state#INVALID }"
          ;;
      esac
    done
    pending="${still_pending# }"
    if [ -n "$pending" ] && ! $progressed; then
      while IFS= read -r line; do
        [ -n "$line" ] && skip_ticket "${line%% *}" "${line#* }"
      done <<<"$waiting_reasons"
      pending=""
    fi
  done
else
  while [ -z "$STOPPED_ON" ] && n="$(next_issue)" && [ -n "$n" ]; do
    run_one "$n" || break
  done
  if [ -z "$STOPPED_ON" ]; then
    while IFS=$'\t' read -r n blockers; do
      [ -n "$n" ] && ! is_skipped "$n" && skip_ticket "$n" "blocked by open $blockers"
    done < <(blocked_issues)
  fi
fi

review_file=""
if [ -n "$STOPPED_ON" ]; then
  log "Run stopped on #$STOPPED_ON; final code review not started (not all tickets are complete)"
elif [ -n "$DONE" ]; then
  issues=""
  for n in $DONE; do issues="$issues #$n"; done
  review_file="$LOG_DIR/code-review.md"
  log "Final code review of $BASE_SHA..HEAD in a fresh session (issues:$issues)"
  claude -p "/mattpocock-skills:code-review since $BASE_SHA. This is the final review across all changes from this run. The originating issues are:$issues (read them with gh issue view). Report findings only: do not edit files, commit, or push." \
    --permission-mode "$PERMISSION_MODE" </dev/null | tee "$review_file" \
    || echo "warning: code review session failed" >&2
fi

log "Summary"
echo "Branch:       $BRANCH"
echo "Implemented: ${DONE:- none}"
echo "Commits:      $(git rev-parse --short "$BASE_SHA")..$(git rev-parse --short HEAD)"
if [ -n "$review_file" ]; then
  echo "Review:       $review_file"
fi
echo "Logs:         $LOG_DIR"
if [ -n "$SKIPPED" ]; then
  echo "Skipped (genuinely blocked):"
  printf '%s' "$SKIPPED" | sed 's/^/  /'
fi
if [ -n "$STOPPED_ON" ]; then
  echo "Stopped on:   #$STOPPED_ON: $STOP_REASON"
  exit 1
fi
if [ -z "$DONE" ] && [ -z "$SKIPPED" ]; then
  echo "No unblocked ready-for-agent issues found."
fi
