import { isValidObjectId } from "mongoose";

import { AppError } from "../../lib/AppError.js";
import { User, type UserDoc } from "../../models/user.model.js";

/** The Account an admin action targets. A malformed id is just an Account that isn't there. */
export async function findTargetAccount(id: string): Promise<UserDoc> {
  const account = isValidObjectId(id) ? await User.findById(id) : null;
  if (!account) {
    throw new AppError("NOT_FOUND", "User not found");
  }
  return account;
}
