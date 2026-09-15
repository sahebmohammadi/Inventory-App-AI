import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll } from "vitest";

/**
 * Runs before the test file's own imports (vitest setupFiles execute first), so
 * `MONGODB_URI` is already pointed at the in-memory server by the time `config/env.ts`
 * reads `process.env` at import time. `dotenv/config` (loaded inside env.ts) never
 * overwrites an already-set var, so this value wins over whatever `.env` has.
 */
const mongod = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongod.getUri();

afterAll(async () => {
  await mongod.stop();
});
