import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";

import { resetMockCatalog } from "@/mocks/catalogHandlers";
import { resetMockDashboard } from "@/mocks/dashboardHandlers";
import { resetMockProducts } from "@/mocks/productHandlers";
import { resetMockState } from "@/mocks/handlers";
import { resetMockSettings } from "@/mocks/settingsHandlers";
import { server } from "@/mocks/server";

import { installMockMatchMedia, setMockMediaMatches } from "./matchMedia";

// jsdom doesn't implement this; input-otp's password-manager-badge detection calls it.
if (!document.elementFromPoint) {
  document.elementFromPoint = () => null;
}

// Radix's dropdown and dialog primitives drive pointer capture and scrolling, neither of
// which jsdom implements. Without these the menu throws before it can open.
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}
if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

installMockMatchMedia();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockState();
  resetMockCatalog();
  resetMockProducts();
  resetMockSettings();
  resetMockDashboard();
  setMockMediaMatches(true);
});
afterAll(() => server.close());
