export function appUrl() {
  const production = process.env.NODE_ENV === "production";
  const fallback = production ? "https://www.cortexdce.club" : "http://localhost:3000";
  try {
    const configured = process.env.APP_URL?.trim();
    if (!configured) return fallback;
    const url = new URL(configured);
    // Plain http only for a production build run on this machine (the e2e suite); never on Vercel.
    const local = !process.env.VERCEL && ["localhost", "127.0.0.1"].includes(url.hostname);
    if ((url.protocol !== "https:" && production && !local) || !["http:", "https:"].includes(url.protocol)) return fallback;
    return url.origin;
  } catch {
    return fallback;
  }
}

export function slugify(input: string, max = 60): string {
  const s = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return s || "item";
}

/** Returns a slug that does not collide, using an async existence probe. */
export async function uniqueSlug(base: string, exists: (slug: string) => Promise<boolean>): Promise<string> {
  const root = slugify(base);
  let candidate = root;
  for (let i = 2; await exists(candidate); i++) candidate = `${root}-${i}`;
  return candidate;
}

/** JSON helpers for list columns stored as strings. */
export function parseList(v: string | null | undefined): string[] {
  if (!v) return [];
  try {
    const p = JSON.parse(v);
    return Array.isArray(p) ? p.map(String) : [];
  } catch {
    return [];
  }
}
export const toList = (v: string[] | undefined | null) => JSON.stringify((v ?? []).map((s) => s.trim()).filter(Boolean));

export function parseJson<T>(v: string | null | undefined, fallback: T): T {
  if (!v) return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

export function readingMinutes(text: string): number {
  return Math.max(1, Math.round(text.trim().split(/\s+/).length / 220));
}

export function excerptOf(markdown: string, n = 180): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > n ? plain.slice(0, n).replace(/\s+\S*$/, "") + "…" : plain;
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** A same-site path to redirect to, or null. One leading "/", then no "/" or "\\" (browsers read "/\\x" as "//x"),
 *  no control characters, and no "{...}" placeholders that the login form fills in. */
export const safePath = (n?: string | null): string | null => (n && /^\/(?![/\\])[^\\{}\u0000-\u001f]*$/.test(n) ? n : null);

/** "Chrome on Windows"-style summary of a User-Agent header, for the sign-in email; never the raw header. */
export function describeDevice(ua: string) {
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "a browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "an unknown device";
  return `${browser} on ${os}`;
}

/** Cookie naming the notice someone closed; the layout reads it so the bar does not flash back. A new notice shows again. */
export const NOTICE_COOKIE = "cortex-notice-closed";

/** One CSV cell. Spreadsheets run cells starting with = + - @ (or a tab / carriage return before them) as formulas, so those get a leading '. */
export const csvCell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? "'" : "") + value.replace(/"/g, '""')}"`;
