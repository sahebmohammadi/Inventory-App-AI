import type { AccountStatus, Role, User as UserEntity, UserPatchInput } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { User, type UserDoc } from "../../models/user.model.js";
import { toUserEntity } from "../auth/user.mapper.js";
import { revokeAllRefreshTokens } from "../auth/sessionRevocation.service.js";
import { findTargetAccount } from "./findTargetAccount.js";

/*
 * Self-protection and last-admin refusals use FORBIDDEN until the contract gains dedicated
 * codes (CONTRACT-CHANGES.md, 2026-09-19 entry: SELF_ACTION, LAST_ADMIN).
 */

const ACTIVE_ADMIN = { role: "ADMIN", status: "ACTIVE" } as const;

type StatusFields = Pick<
  UserDoc,
  "role" | "status" | "statusReason" | "statusChangedAt" | "statusChangedBy"
>;

function snapshot(account: UserDoc): StatusFields {
  return {
    role: account.role,
    status: account.status,
    statusReason: account.statusReason,
    statusChangedAt: account.statusChangedAt,
    statusChangedBy: account.statusChangedBy,
  };
}

function isActiveAdmin(role: Role, status: AccountStatus): boolean {
  return role === "ADMIN" && status === "ACTIVE";
}

function assertTransitionAllowed(target: UserDoc, nextStatus: AccountStatus): void {
  if (nextStatus === "PENDING") {
    throw new AppError("FORBIDDEN", "An account can't be sent back to pending");
  }
  // Approve and reinstate both let the Account in, so both need a real email first.
  // Not EMAIL_UNVERIFIED: that's a Gate code, and the Gate belongs to the target, not the admin.
  if (nextStatus === "ACTIVE" && !target.emailVerified) {
    throw new AppError("FORBIDDEN", "This user's email isn't verified yet");
  }
}

function assertNotSelfDestructive(actor: UserDoc, target: UserDoc, next: StatusFields): void {
  if (!actor._id.equals(target._id)) return;
  if (next.status === "REJECTED") {
    throw new AppError("FORBIDDEN", "You can't reject your own account");
  }
  if (target.role === "ADMIN" && next.role !== "ADMIN") {
    throw new AppError("FORBIDDEN", "You can't remove your own admin role");
  }
}

async function assertAnotherActiveAdminExists(target: UserDoc): Promise<void> {
  const another = await User.exists({ ...ACTIVE_ADMIN, _id: { $ne: target._id } });
  if (!another) {
    throw new AppError("FORBIDDEN", "The last active admin can't be demoted or rejected");
  }
}

/**
 * Apply the change, then re-count. Two admins demoting each other at once can both pass the
 * pre-check; without transactions (standalone Mongo) the recount is what catches it, and both
 * writes revert rather than leaving no admin at all.
 */
async function saveKeepingAnActiveAdmin(target: UserDoc, previous: StatusFields): Promise<void> {
  await target.save();
  if ((await User.countDocuments(ACTIVE_ADMIN)) > 0) return;

  target.set(previous);
  await target.save();
  throw new AppError("FORBIDDEN", "The last active admin can't be demoted or rejected");
}

/** PATCH /users/:id — approve, reject, reinstate, change role. */
export async function updateUser(
  actor: UserDoc,
  targetId: string,
  patch: UserPatchInput,
): Promise<UserEntity> {
  const target = await findTargetAccount(targetId);
  const previous = snapshot(target);
  const next: StatusFields = {
    ...previous,
    role: patch.role ?? previous.role,
    status: patch.status ?? previous.status,
  };
  const statusChanges = next.status !== previous.status;

  if (statusChanges) assertTransitionAllowed(target, next.status);
  assertNotSelfDestructive(actor, target, next);

  const losesActiveAdmin =
    isActiveAdmin(previous.role, previous.status) && !isActiveAdmin(next.role, next.status);
  if (losesActiveAdmin) await assertAnotherActiveAdminExists(target);

  if (statusChanges) {
    next.statusChangedAt = new Date();
    next.statusChangedBy = actor._id;
  }
  // The reason explains a rejection; it has no meaning once the Account isn't rejected.
  if (next.status === "REJECTED") {
    if (patch.statusReason !== undefined) next.statusReason = patch.statusReason;
  } else {
    next.statusReason = undefined;
  }

  // Rejection leaves `role` alone, so reinstating restores the prior role by itself.
  target.set(next);
  if (losesActiveAdmin) {
    await saveKeepingAnActiveAdmin(target, previous);
  } else {
    await target.save();
  }

  if (statusChanges && next.status === "REJECTED") {
    await revokeAllRefreshTokens(target._id);
  }

  return toUserEntity(target);
}
