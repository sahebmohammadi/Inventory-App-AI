import type { NextFunction, Request, Response } from "express";
import type { UserPatchInput, UserQuery } from "@inventory/shared";

import { sendData } from "../lib/response.js";
import { signedInAccount } from "../middleware/requireAuth.js";
import {
  issueTemporaryPassword,
  resendVerificationFor,
  unlinkTelegramFor,
  verifyEmailManually,
} from "../services/users/userAdminCredentials.service.js";
import { listUsers } from "../services/users/userList.service.js";
import { updateUser } from "../services/users/userStatus.service.js";

type IdParams = { id: string };

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { users, meta } = await listUsers(req.query as unknown as UserQuery);
    sendData(res, users, 200, meta);
  } catch (err) {
    next(err);
  }
}

export async function patch(
  req: Request<IdParams>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await updateUser(
      signedInAccount(req),
      req.params.id,
      req.body as UserPatchInput,
    );
    sendData(res, user, 200);
  } catch (err) {
    next(err);
  }
}

export async function temporaryPassword(
  req: Request<IdParams>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    sendData(res, await issueTemporaryPassword(req.params.id), 200);
  } catch (err) {
    next(err);
  }
}

export async function verifyManually(
  req: Request<IdParams>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    sendData(res, await verifyEmailManually(signedInAccount(req), req.params.id), 200);
  } catch (err) {
    next(err);
  }
}

export async function resendVerification(
  req: Request<IdParams>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    sendData(res, await resendVerificationFor(req.params.id), 200);
  } catch (err) {
    next(err);
  }
}

export async function unlinkTelegram(
  req: Request<IdParams>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    sendData(res, await unlinkTelegramFor(req.params.id), 200);
  } catch (err) {
    next(err);
  }
}
