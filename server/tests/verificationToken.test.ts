import type { ErrorCode } from "@inventory/shared";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { connectDb } from "../src/config/db.js";
import { AppError } from "../src/lib/AppError.js";
import { User } from "../src/models/user.model.js";
import {
  VERIFICATION_TOKEN_TTL_MS,
  VerificationToken,
} from "../src/models/verificationToken.model.js";
import {
  findUsableVerificationToken,
  issueVerificationToken,
} from "../src/services/auth/verificationToken.service.js";

const SEVEN_DAYS_IN_SECONDS = 7 * 24 * 60 * 60;

beforeAll(async () => {
  await connectDb();
});

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all([User.deleteMany({}), VerificationToken.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
});

async function createAccount() {
  return User.create({
    displayName: "Priya Password",
    email: "priya@example.com",
    passwordHash: "not-a-real-hash",
    role: "STAFF",
    status: "ACTIVE",
    emailVerified: true,
    emailVerifiedAt: new Date(),
    mustChangePassword: false,
    statusChangedAt: null,
    statusChangedBy: null,
    lastLoginAt: null,
  });
}

async function expectErrorCode(promise: Promise<unknown>, code: ErrorCode) {
  const error = await promise.then(
    () => undefined,
    (err: unknown) => err,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
}

describe("findUsableVerificationToken", () => {
  it("returns the record for a fresh token without consuming it", async () => {
    const account = await createAccount();
    const rawToken = await issueVerificationToken(account._id, "TELEGRAM_LINK", { telegramId: 1 });

    const record = await findUsableVerificationToken(rawToken, "TELEGRAM_LINK");

    expect(String(record.user)).toBe(String(account._id));
    expect(record.payload).toEqual({ telegramId: 1 });
    const stored = await VerificationToken.findById(record._id);
    expect(stored!.usedAt).toBeNull();
    await expect(findUsableVerificationToken(rawToken, "TELEGRAM_LINK")).resolves.toBeDefined();
  });

  it("throws TOKEN_INVALID for an unknown token", async () => {
    await expectErrorCode(findUsableVerificationToken("not-a-real-token", "EMAIL_VERIFY"), "TOKEN_INVALID");
  });

  it("throws TOKEN_INVALID for a token of another purpose", async () => {
    const account = await createAccount();
    const rawToken = await issueVerificationToken(account._id, "EMAIL_VERIFY");

    await expectErrorCode(findUsableVerificationToken(rawToken, "PASSWORD_RESET"), "TOKEN_INVALID");
  });

  it("throws TOKEN_INVALID for a used token", async () => {
    const account = await createAccount();
    const rawToken = await issueVerificationToken(account._id, "EMAIL_VERIFY");
    const record = await findUsableVerificationToken(rawToken, "EMAIL_VERIFY");
    record.usedAt = new Date();
    await record.save();

    await expectErrorCode(findUsableVerificationToken(rawToken, "EMAIL_VERIFY"), "TOKEN_INVALID");
  });

  it("throws TOKEN_INVALID for a token superseded by a newer one of the same purpose", async () => {
    const account = await createAccount();
    const olderToken = await issueVerificationToken(account._id, "EMAIL_VERIFY");
    const newerToken = await issueVerificationToken(account._id, "EMAIL_VERIFY");

    await expectErrorCode(findUsableVerificationToken(olderToken, "EMAIL_VERIFY"), "TOKEN_INVALID");
    await expect(findUsableVerificationToken(newerToken, "EMAIL_VERIFY")).resolves.toBeDefined();
  });

  it("throws TOKEN_EXPIRED once the purpose's TTL has passed", async () => {
    const account = await createAccount();
    const rawToken = await issueVerificationToken(account._id, "EMAIL_VERIFY");

    vi.setSystemTime(Date.now() + VERIFICATION_TOKEN_TTL_MS.EMAIL_VERIFY + 1000);

    await expectErrorCode(findUsableVerificationToken(rawToken, "EMAIL_VERIFY"), "TOKEN_EXPIRED");
  });
});

describe("VerificationToken TTL index", () => {
  async function expiresAtIndexes() {
    const indexes = await VerificationToken.collection.indexes();
    return indexes.filter((index) => Object.keys(index.key).join() === "expiresAt");
  }

  it("purges tokens 7 days after expiresAt", async () => {
    const indexes = await expiresAtIndexes();

    expect(indexes).toHaveLength(1);
    expect(await VerificationToken.collection.indexExists("tokenHash_1")).toBe(true);
    expect(indexes[0]!.expireAfterSeconds).toBe(SEVEN_DAYS_IN_SECONDS);
  });

  it("replaces an old at-expiry TTL index on connect rather than adding a second one", async () => {
    await VerificationToken.collection.dropIndex("expiresAt_1");
    await VerificationToken.collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });

    await connectDb();

    const indexes = await expiresAtIndexes();
    expect(indexes).toHaveLength(1);
    expect(indexes[0]!.expireAfterSeconds).toBe(SEVEN_DAYS_IN_SECONDS);
  });
});
