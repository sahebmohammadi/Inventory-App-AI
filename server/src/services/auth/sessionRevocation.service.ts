import type { Types } from "mongoose";

import { RefreshToken } from "../../models/refreshToken.model.js";

/**
 * Ends every Device session an Account holds: its next refresh fails. The current access token
 * still works until it expires, but the guards re-read the Account on every request anyway.
 */
export async function revokeAllRefreshTokens(userId: Types.ObjectId): Promise<void> {
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
}
