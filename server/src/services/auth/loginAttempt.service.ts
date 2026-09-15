import { LoginAttempt } from "../../models/loginAttempt.model.js";

const LOCK_THRESHOLD = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

export interface LockState {
  locked: boolean;
  retryAfterSeconds?: number;
}

/**
 * Lockout is derived purely from LoginAttempt — no counter field on User. Locked iff the
 * most recent LOCK_THRESHOLD attempts are all failures and the newest one is within the
 * lock window. Called both before checking credentials (refuse outright if already locked)
 * and again right after recording a fresh failure, so the Nth consecutive failure itself —
 * not the N+1th — is the one that comes back 423 (AC #15).
 */
export async function checkLockout(email: string): Promise<LockState> {
  const recent = await LoginAttempt.find({ email })
    .sort({ createdAt: -1 })
    .limit(LOCK_THRESHOLD)
    .lean();

  if (recent.length < LOCK_THRESHOLD || recent.some((attempt) => attempt.success)) {
    return { locked: false };
  }

  const mostRecent = recent[0];
  if (!mostRecent) {
    return { locked: false };
  }

  const lockedUntil = mostRecent.createdAt.getTime() + LOCK_DURATION_MS;
  const now = Date.now();

  if (now < lockedUntil) {
    return { locked: true, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000) };
  }
  return { locked: false };
}

export async function recordAttempt(
  email: string,
  ip: string | undefined,
  success: boolean,
): Promise<void> {
  await LoginAttempt.create({ email, ip, success, createdAt: new Date() });
}
