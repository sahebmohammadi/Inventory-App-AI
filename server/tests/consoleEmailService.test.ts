import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConsoleEmailService } from "../src/services/email/consoleEmailService.js";

describe("ConsoleEmailService", () => {
  let mailDir: string;

  beforeEach(async () => {
    mailDir = await mkdtemp(path.join(tmpdir(), "console-mail-"));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(mailDir, { recursive: true, force: true });
  });

  it("writes a rendered file containing the link and logs only the file path", async () => {
    const logged: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(" "));
    });
    const url = "http://localhost:5173/verify-email?token=secret-token-value";

    await new ConsoleEmailService(mailDir).sendEmailVerification("person@example.com", {
      displayName: "Person",
      url,
    });

    expect(logged).toHaveLength(1);
    const filePath = logged[0]!.replace("[email:console] wrote ", "");
    expect(path.dirname(filePath)).toBe(mailDir);
    expect(logged[0]).not.toContain("secret-token-value");
    expect(logged[0]).not.toContain("person@example.com");

    const html = await readFile(filePath, "utf8");
    expect(html).toContain(url);
    expect(html).toContain("Verify your email");
  });
});
