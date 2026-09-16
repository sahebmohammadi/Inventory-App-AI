import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { escapeHtml, type RenderedEmail } from "./emailTemplates.js";
import { TemplatedEmailService } from "./templatedEmailService.js";

const DEFAULT_MAIL_DIR = path.resolve(process.cwd(), ".mail");

/**
 * Dev adapter (PRD §3.6): writes one rendered HTML file per message to a git-ignored mail
 * directory, and prints only the file path to stdout — never the URL or a token, so a
 * verification/reset/link secret is never captured in log output.
 */
export class ConsoleEmailService extends TemplatedEmailService {
  constructor(private readonly mailDir: string = DEFAULT_MAIL_DIR) {
    super();
  }

  protected async deliver(to: string, kind: string, email: RenderedEmail): Promise<void> {
    await mkdir(this.mailDir, { recursive: true });
    const filePath = path.join(this.mailDir, `${Date.now()}-${kind}.html`);
    const envelope = `<!-- To: ${escapeHtml(to)} | Subject: ${escapeHtml(email.subject)} -->\n`;
    await writeFile(filePath, envelope + email.html, "utf8");
    console.log(`[email:console] wrote ${filePath}`);
  }
}
