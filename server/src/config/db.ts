import mongoose from "mongoose";

import { VerificationToken } from "../models/verificationToken.model.js";
import { env } from "./env.js";

export async function connectDb(): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.MONGODB_URI);
  // autoIndex can't change an existing index's TTL (it conflicts on the same key), so the
  // VerificationToken indexes are rebuilt here whenever their options differ from the schema.
  await VerificationToken.syncIndexes();

  console.log(`MongoDB Connected: ${mongoose.connection.host}`);
}
