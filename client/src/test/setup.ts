import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";

import { resetMockState } from "@/mocks/handlers";
import { server } from "@/mocks/server";

// jsdom doesn't implement this; input-otp's password-manager-badge detection calls it.
if (!document.elementFromPoint) {
  document.elementFromPoint = () => null;
}

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockState();
});
afterAll(() => server.close());
