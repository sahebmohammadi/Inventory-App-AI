/** Minimal cookie-jar helpers — supertest doesn't persist cookies across requests itself. */

export function parseCookies(setCookieHeaders: string[] | undefined): Record<string, string> {
  const jar: Record<string, string> = {};
  for (const line of setCookieHeaders ?? []) {
    const pair = line.split(";")[0] ?? "";
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    jar[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
  }
  return jar;
}

export function cookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}
