import { isValidObjectId } from "mongoose";

import { AppError } from "../../lib/AppError.js";
import { User, type UserDoc } from "../../models/user.model.js";

/**
 * Resolves an access token's subject to the live Account. Guards read role, status and Gates
 * from this document, never from the token's claims (docs/adr/0001), so a demotion or
 * rejection takes effect on the very next request.
 */
export async function findAccountForToken(subject: string): Promise<UserDoc> {
  const account = isValidObjectId(subject) ? await User.findById(subject) : null;
  if (!account) {
    throw new AppError("TOKEN_INVALID", "Invalid access token");
  }
  return account;
}
