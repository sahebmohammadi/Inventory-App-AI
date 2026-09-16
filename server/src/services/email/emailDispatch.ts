import type { Types } from "mongoose";

import { User, type EmailMessageType } from "../../models/user.model.js";
import type { EmailService } from "./emailService.js";
import { getEmailService } from "./index.js";

const MAX_ATTEMPTS = 3;
let baseDelayMs = 1000;
const inFlight = new Set<Promise<void>>();

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function deliverWithRetry(
  accountId: Types.ObjectId,
  type: EmailMessageType,
  send: (service: EmailService) => Promise<void>,
): Promise<void> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await send(getEmailService());
    } catch (err) {
      lastError = err;
      if (attempt < MAX_ATTEMPTS) {
        await wait(baseDelayMs * 2 ** (attempt - 1));
      }
      continue;
    }

    await User.updateOne(
      { _id: accountId, lastEmailFailedAt: { $ne: null } },
      { $set: { lastEmailFailedAt: null, lastEmailFailedType: null } },
    );
    return;
  }

  // Only the id, type and provider message: the send closure holds the link, and it must never
  // reach a log line.
  console.error(
    `[email:dispatch] permanent failure account=${String(accountId)} type=${type} error=${errorMessage(lastError)}`,
  );
  await User.updateOne(
    { _id: accountId },
    { $set: { lastEmailFailedAt: new Date(), lastEmailFailedType: type } },
  );
}

/**
 * The only way callers send email. Fire-and-forget: returns immediately, retries in the
 * background with exponential backoff, records a permanent failure on the Account, and never
 * throws into the request that triggered it.
 */
export function dispatchEmail(
  accountId: Types.ObjectId,
  type: EmailMessageType,
  send: (service: EmailService) => Promise<void>,
): void {
  const job = deliverWithRetry(accountId, type, send).catch((err: unknown) => {
    console.error(
      `[email:dispatch] could not record delivery outcome account=${String(accountId)} type=${type} error=${errorMessage(err)}`,
    );
  });
  inFlight.add(job);
  void job.finally(() => inFlight.delete(job));
}

/** Test-only: backoff base delay, so retries run instantly. */
export function setEmailDispatchBaseDelayMs(ms: number): void {
  baseDelayMs = ms;
}

/** Test-only: resolves once every in-flight dispatch (including retries) has settled. */
export async function waitForEmailDispatches(): Promise<void> {
  while (inFlight.size > 0) {
    await Promise.all(inFlight);
  }
}
