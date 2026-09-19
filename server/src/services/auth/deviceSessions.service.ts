import type { DeviceSession, DeviceSessionListResponse } from "@inventory/shared";
import type { Types } from "mongoose";

import { RefreshToken } from "../../models/refreshToken.model.js";

interface FamilyRow {
  _id: string;
  signedInAt: Date;
  lastActiveAt: Date;
  userAgent?: string | null;
  ip?: string | null;
  current: boolean;
}

/**
 * GET /auth/sessions. A Device session is one refresh-token family: rotation adds a token to
 * the family and revokes the previous one, so a family is live while its newest token is
 * unrevoked and unexpired. The access token shares its jti with the refresh token it was
 * issued alongside, which is how the caller's own family is found.
 */
export async function listDeviceSessions(
  userId: Types.ObjectId,
  currentJti: string,
): Promise<DeviceSessionListResponse> {
  const rows = await RefreshToken.aggregate<FamilyRow>([
    { $match: { user: userId } },
    { $sort: { createdAt: 1 } },
    {
      $group: {
        _id: "$family",
        signedInAt: { $first: "$createdAt" },
        lastActiveAt: { $last: "$createdAt" },
        userAgent: { $last: "$userAgent" },
        ip: { $last: "$ip" },
        revokedAt: { $last: "$revokedAt" },
        expiresAt: { $last: "$expiresAt" },
        jtis: { $push: "$jti" },
      },
    },
    { $match: { revokedAt: null, expiresAt: { $gt: new Date() } } },
    { $sort: { lastActiveAt: -1 } },
    {
      $project: {
        signedInAt: 1,
        lastActiveAt: 1,
        userAgent: 1,
        ip: 1,
        current: { $in: [currentJti, "$jtis"] },
      },
    },
  ]);

  return { sessions: rows.map(toDeviceSession) };
}

function toDeviceSession(row: FamilyRow): DeviceSession {
  return {
    id: row._id,
    signedInAt: row.signedInAt.toISOString(),
    lastActiveAt: row.lastActiveAt.toISOString(),
    ...(row.userAgent ? { userAgent: row.userAgent } : {}),
    ...(row.ip ? { ip: row.ip } : {}),
    current: row.current,
  };
}

