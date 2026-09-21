import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..", "src");
const ALLOWED = new Set([join("services", "stock.service.ts"), join("models", "product.model.ts")]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : path.endsWith(".ts") ? [path] : [];
  });
}

// An update operator aimed at `quantity`, or a direct assignment to it.
const QUANTITY_WRITE = /\$(?:inc|set|min|max|mul)\s*:\s*\{[^}]*\bquantity\b|\.quantity\s*(?:[-+*/]?=)(?!=)/;

describe("root CLAUDE.md rule 1", () => {
  it("only stock.service.ts writes product.quantity", () => {
    const offenders = sourceFiles(SRC)
      .filter((file) => !ALLOWED.has(relative(SRC, file)))
      .filter((file) => QUANTITY_WRITE.test(readFileSync(file, "utf8")))
      .map((file) => relative(SRC, file));

    expect(offenders).toEqual([]);
  });
});
