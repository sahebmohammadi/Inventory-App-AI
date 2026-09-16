import bcrypt from "bcrypt";
import type { ChangePasswordInput, User as UserEntity } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { hashPassword } from "../../lib/password.js";
import { RefreshToken } from "../../models/refreshToken.model.js";
import { User } from "../../models/user.model.js";
import { toUserEntity } from "./user.mapper.js";

export async function changePassword(
  userId: string,
  currentJti: string,
  input: ChangePasswordInput,
): Promise<UserEntity> {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Authentication required");
  }

  // currentPassword is required unless mustChangePassword is set (PRD §3.3) — a static
  // schema can't express that, so the service layer enforces it.
  if (!user.mustChangePassword) {
    const ok =
      input.currentPassword != null && user.passwordHash != null
        ? await bcrypt.compare(input.currentPassword, user.passwordHash)
        : false;
    if (!ok) {
      throw new AppError("INVALID_CREDENTIALS", "Current password is incorrect");
    }
  }

  user.passwordHash = await hashPassword(input.newPassword);
  user.mustChangePassword = false;
  await user.save();

  // Revoke every refresh token except the current session's.
  await RefreshToken.updateMany(
    { user: user._id, jti: { $ne: currentJti }, revokedAt: null },
    { revokedAt: new Date() },
  );

  return toUserEntity(user);
}
