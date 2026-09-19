import type { PipelineStage } from "mongoose";
import type { User as UserEntity, UserQuery } from "@inventory/shared";

import { User, type UserAttrs } from "../../models/user.model.js";
import { toUserEntity } from "../auth/user.mapper.js";

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildMatch({ status, role, verified, search }: UserQuery): PipelineStage.Match["$match"] {
  const match: PipelineStage.Match["$match"] = {};
  if (status) match.status = status;
  if (role) match.role = role;
  if (verified !== undefined) match.emailVerified = verified;

  const term = search?.trim();
  if (term) {
    const pattern = new RegExp(escapeRegex(term), "i");
    match.$or = [{ displayName: pattern }, { email: pattern }, { telegramUsername: pattern }];
  }
  return match;
}

/** GET /users — PENDING Accounts first (they're waiting on an admin), then newest first. */
export async function listUsers(query: UserQuery): Promise<{ users: UserEntity[] }> {
  const rows = await User.aggregate<UserAttrs>([
    { $match: buildMatch(query) },
    { $addFields: { pendingRank: { $cond: [{ $eq: ["$status", "PENDING"] }, 0, 1] } } },
    { $sort: { pendingRank: 1, createdAt: -1, _id: -1 } },
    { $project: { pendingRank: 0 } },
  ]);
  return { users: rows.map((row) => toUserEntity(User.hydrate(row))) };
}
