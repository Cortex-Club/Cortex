import { Hono, type Context } from "hono";
import { getCookie } from "hono/cookie";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { HttpError, SESSION_COOKIE, viewerFromToken, requirePerm, requireUser, type Viewer } from "@/lib/auth";
import type { Permission } from "@/lib/permissions";

export type Env = { Variables: { viewer: Viewer | null } };
export type Ctx = Context<Env>;

export const router = () => new Hono<Env>();

export const viewerOf = (c: Ctx) => c.get("viewer");
/** Any signed-in (possibly unverified) account. */
export const needUser = (c: Ctx) => requireUser(viewerOf(c));
/** Verified account that holds `perm`. Every protected endpoint calls this itself — no frontend trust. */
export const need = (c: Ctx, perm: Permission) => requirePerm(viewerOf(c), perm);

export function flattenZod(err: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const i of err.issues) {
    const key = i.path.join(".") || "_";
    fields[key] ??= i.message;
  }
  return fields;
}

export async function body<S extends ZodTypeAny>(c: Ctx, schema: S): Promise<z.infer<S>> {
  const maxBytes = 1024 * 1024;
  const declaredLength = Number(c.req.header("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw new HttpError(413, "Request body is too large.");

  const stream = c.req.raw.body;
  if (!stream) throw new HttpError(400, "Invalid request body.");
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new HttpError(413, "Request body is too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let raw: unknown;
  try { raw = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new HttpError(400, "Invalid JSON request body."); }
  if (raw && typeof raw === "object" && "_cortex_hp" in raw && typeof raw._cortex_hp === "string" && raw._cortex_hp.trim()) {
    throw new HttpError(400, "Invalid request.");
  }
  const r = schema.safeParse(raw);
  if (!r.success) throw new HttpError(422, "Please check the highlighted fields.", flattenZod(r.error));
  return r.data;
}

export function clientIp(c: Ctx): string {
  return c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || c.req.header("x-real-ip") || "local";
}

/** Reject cross-site mutations. Cookies are SameSite=Lax; this is defence in depth. */
export async function originGuard(c: Ctx, next: () => Promise<void>) {
  const m = c.req.method;
  if (m !== "GET" && m !== "HEAD" && m !== "OPTIONS") {
    const origin = c.req.header("origin");
    const referer = c.req.header("referer");
    const target = origin || referer;
    if (target) {
      const host = c.req.header("x-forwarded-host") ?? c.req.header("host");
      let originHost: string | null = null;
      try { originHost = new URL(target).host; } catch { /* "null" or malformed Origin/Referer → blocked below */ }
      if (!host || originHost !== host) throw new HttpError(403, "Cross-site request blocked.");
    }
  }
  await next();
}

export async function loadViewer(c: Ctx, next: () => Promise<void>) {
  c.set("viewer", await viewerFromToken(getCookie(c, SESSION_COOKIE)));
  await next();
}

export function errorHandler(err: Error, c: Context) {
  if (err instanceof HttpError) return c.json({ error: err.message, fields: err.fields }, err.status as 400);
  if (err instanceof ZodError) return c.json({ error: "Please check the highlighted fields.", fields: flattenZod(err) }, 422);
  // The ref in the response matches the log line, so a reported error can be found in the Vercel logs.
  const ref = crypto.randomUUID().slice(0, 8);
  console.error(`[api] unhandled ref=${ref} ${c.req.method} ${c.req.path}`, err);
  return c.json({ error: `Something went wrong on our side. Please try again. (ref ${ref})`, ref }, 500);
}

export const ok = (c: Context, data: Record<string, unknown> = {}) => c.json({ ok: true, ...data });
