import type { User as UserEntity } from "@inventory/shared";
import type { Types } from "mongoose";

import { loadAccount } from "./credentials.service.js";
import { toUserEntity } from "./user.mapper.js";

/** PATCH /auth/profile. */
export async function renameAccount(userId: Types.ObjectId, displayName: string): Promise<UserEntity> {
  const account = await loadAccount(userId);
  account.displayName = displayName;
  await account.save();
  return toUserEntity(account);
}
