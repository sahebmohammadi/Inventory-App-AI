import { describe, expect, it } from "vitest";

import { loginPathWithNext, safeNextPath } from "./nextPath";

describe("safeNextPath", () => {
  it.each(["/app", "/app/dashboard", "/app/products?search=bolt&page=2", "/app?x=1"])(
    "accepts the signed-in page %s",
    (path) => expect(safeNextPath(path)).toBe(path),
  );

  it.each([
    null,
    "",
    "//evil.example",
    "/\\evil.example",
    "https://evil.example/app",
    "javascript:alert(1)",
    "/login",
    "/pending",
    "/application",
    "app/dashboard",
  ])("refuses %s", (raw) => expect(safeNextPath(raw)).toBeNull());
});

describe("loginPathWithNext", () => {
  it("remembers the path and query string", () => {
    const url = new URL("http://localhost/app/products?search=bolt");
    expect(loginPathWithNext(url)).toBe("/login?next=%2Fapp%2Fproducts%3Fsearch%3Dbolt");
  });
});
