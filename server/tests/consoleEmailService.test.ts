import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConsoleEmailService } from "../src/services/email/consoleEmailService.js";

const MAIL_DIR = path.resolve(process.cwd(), ".mail");

afterEach(async () => {
  await rm(MAIL_DIR, { recursive: true, force: true });
});

describe("ConsoleEmailService", () => {
  it("writes an HTML file containing the link and logs only the file path, never the URL or token", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const service = new ConsoleEmailService();
    const secretUrl = "http://localhost:5173/verify-email?token=super-secret-token";

    await service.sendEmailVerification("person@example.com", {
      displayName: "Person",
      url: secretUrl,
    });

    expect(logSpy).toHaveBeenCalledTimes(1);
    const loggedLine = logSpy.mock.calls[0]!.join(" ");
    expect(loggedLine).not.toContain("super-secret-token");
    expect(loggedLine).toMatch(/\.mail[\\/].+\.html$/);

    const filePath = loggedLine.match(/(\S+\.html)/)![1]!;
    const html = await readFile(filePath, "utf8");
    expect(html).toContain(secretUrl);

    logSpy.mockRestore();
  });
});
