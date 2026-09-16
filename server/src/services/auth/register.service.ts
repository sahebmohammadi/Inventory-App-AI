import type { Request } from "express";
import bcrypt from "bcrypt";
import type { RegisterInput, RegisterResponse } from "@inventory/shared";

import { AppError } from "../../lib/AppError.js";
import { buildAppLink } from "../../lib/appLink.js";
import { User } from "../../models/user.model.js";
import { devMailUrlFor } from "../email/devMailUrl.js";
import { dispatchEmail } from "../email/emailDispatch.js";
import { resolveBootstrapAccountFields } from "./accountBootstrap.service.js";
import { issueSession, type SessionTokens } from "./session.service.js";
import { toUserEntity } from "./user.mapper.js";
import { issueVerificationToken } from "./verificationToken.service.js";

const BCRYPT_COST = 12;

export async function registerWithPassword(
  input: RegisterInput,
  req: Request,
): Promise<{ response: RegisterResponse; tokens: SessionTokens }> {
  const existing = await User.findOne({ email: input.email });
  if (existing) {
    throw new AppError("DUPLICATE_EMAIL", "An account with this email already exists");
  }

  const { isFirstAccount, fields } = await resolveBootstrapAccountFields();
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  const user = new User({
    displayName: input.displayName,
    email: input.email,
    passwordHash,
    role: fields.role,
    status: fields.status,
    emailVerified: fields.emailVerified,
    emailVerifiedAt: fields.emailVerifiedAt,
    mustChangePassword: false,
    statusChangedAt: null,
    statusChangedBy: null,
    lastLoginAt: null,
  });

  await user.save();

  let devMailUrl: string | undefined;
  if (!isFirstAccount) {
    const rawToken = await issueVerificationToken(user._id, "EMAIL_VERIFY");
    const url = buildAppLink("/verify-email", rawToken);
    dispatchEmail(user._id, "EMAIL_VERIFY", (email) =>
      email.sendEmailVerification(user.email, { displayName: user.displayName, url }),
    );
    devMailUrl = devMailUrlFor(url);
  }

  const tokens = await issueSession(user, req);
  return {
    response: { user: toUserEntity(user), ...(devMailUrl ? { devMailUrl } : {}) },
    tokens,
  };
}
