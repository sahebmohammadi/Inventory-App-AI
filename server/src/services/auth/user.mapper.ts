import type { User as UserEntity } from "@inventory/shared";

import type { UserDoc } from "../../models/user.model.js";

/** Maps a User document to exactly the userEntitySchema shape — never includes passwordHash. */
export function toUserEntity(user: UserDoc): UserEntity {
  return {
    _id: user._id.toString(),
    displayName: user.displayName,
    email: user.email,
    emailVerified: user.emailVerified,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    hasPassword: Boolean(user.passwordHash),
    telegramId: user.telegramId,
    telegramUsername: user.telegramUsername,
    role: user.role,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    statusReason: user.statusReason,
    statusChangedAt: user.statusChangedAt ? user.statusChangedAt.toISOString() : null,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
