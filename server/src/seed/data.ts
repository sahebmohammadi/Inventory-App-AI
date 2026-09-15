import type { AccountStatus, Role } from "@inventory/shared";

/**
 * Shared plaintext password for every seed user with a password credential — hashed at
 * seed-run time (bcrypt cost 12), never stored or logged as plaintext anywhere else.
 * Documented once, here and in the task report, for manual login during development.
 */
export const SEED_PASSWORD = "ChangeMe123";

export interface SeedUserDef {
  email: string;
  displayName: string;
  role: Role;
  status: AccountStatus;
  emailVerified: boolean;
  withPassword: boolean;
  telegramId?: number;
  statusReason?: string;
}

/**
 * The 6 named users from tasks/TASKS.md — inserted directly via Mongoose, not HTTP.
 * The first entry (admin) is inserted first since REJECTED's statusChangedBy references it.
 */
export const SEED_USERS: SeedUserDef[] = [
  {
    email: "admin@seed.local",
    displayName: "Ava Admin",
    role: "ADMIN",
    status: "ACTIVE",
    emailVerified: true,
    withPassword: true,
    telegramId: 900000001,
  },
  {
    email: "staff.active@seed.local",
    displayName: "Sam Staff",
    role: "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    withPassword: true,
  },
  {
    email: "staff.telegram@seed.local",
    displayName: "Theo Telegram",
    role: "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    withPassword: true,
    telegramId: 900000002,
  },
  {
    email: "staff.pending.verified@seed.local",
    displayName: "Piper Pending",
    role: "STAFF",
    status: "PENDING",
    emailVerified: true,
    withPassword: true,
  },
  {
    email: "staff.pending.unverified@seed.local",
    displayName: "Uma Unverified",
    role: "STAFF",
    status: "PENDING",
    emailVerified: false,
    withPassword: true,
  },
  {
    email: "staff.rejected@seed.local",
    displayName: "Rex Rejected",
    role: "STAFF",
    status: "REJECTED",
    emailVerified: true,
    withPassword: true,
    statusReason: "Seed data — rejected for QA",
  },
];
