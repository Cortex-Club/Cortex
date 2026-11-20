import nodemailer, { type Transporter } from "nodemailer";
import { after } from "next/server";
import { db } from "../db";
import { DEFAULT_EMAIL_PREFS, type EmailPrefs } from "../constants";
import { parseJson } from "../utils";
import { templates, type Rendered, type TemplateName } from "./templates";

/**
 * Centralised email service.
 *  - Every message is written to EmailOutbox first, so a provider outage never loses mail or breaks the request.
 *  - `dedupeKey` (unique) guarantees the same logical notification is never queued twice.
 *  - Failed sends retry with backoff (see BACKOFF_MIN) via processOutbox(), run by instrumentation.ts every minute
 *    (non-Vercel) and by Vercel Cron / external schedulers via /api/cron/email.
 *  - Credentials are read from the server environment only.
 */

const MAX_ATTEMPTS = 6;
// Once a message is sent (or given up on) its body is no longer needed: drop it, so sign-in, reset and verify links
// never sit in the database after delivery. Without SMTP (development, tests) the outbox is the only inbox, so it keeps them.
const SPENT = { html: "", text: "" };
const BACKOFF_MIN = [1, 5, 15, 60, 240, 720];

let transporter: Transporter | null | undefined;
function getTransport() {
  if (transporter !== undefined) return transporter;
  const host = process.env.SMTP_HOST;
  transporter = host
    ? nodemailer.createTransport({
        host,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: Number(process.env.SMTP_PORT ?? 587) === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      })
    : null;
  return transporter;
}

type QueueInput = { to: string; template: string; rendered: Rendered; dedupeKey?: string };

async function enqueue({ to, template, rendered, dedupeKey }: QueueInput): Promise<string | null> {
  try {
    const row = await db.emailOutbox.create({
      data: { toEmail: to, template, subject: rendered.subject, html: rendered.html, text: rendered.text, dedupeKey },
    });
    return row.id;
  } catch (e: unknown) {
    if ((e as { code?: string }).code === "P2002") return null; // duplicate dedupeKey → already queued/sent
    console.error("[email] enqueue failed", e);
    return null;
  }
}

async function attempt(id: string) {
  const row = await db.emailOutbox.findUnique({ where: { id } });
  if (!row || row.status === "sent") return;
  const t = getTransport();
  try {
    if (t) {
      await t.sendMail({ from: process.env.EMAIL_FROM ?? "CORTEX <no-reply@localhost>", to: row.toEmail, subject: row.subject, html: row.html, text: row.text });
    } else {
      console.log(`\n[email:dev] to=${row.toEmail}\n  subject: ${row.subject}\n  ${row.text.split("\n").filter(Boolean).slice(0, 12).join("\n  ")}\n`);
    }
    await db.emailOutbox.update({ where: { id }, data: { status: "sent", sentAt: new Date(), attempts: { increment: 1 }, lastError: null, ...(t ? SPENT : {}) } });
  } catch (e) {
    const attempts = row.attempts + 1;
    const message = e instanceof Error ? e.message : String(e);
    const final = attempts >= MAX_ATTEMPTS;
    console.error(`[email] delivery failed (attempt ${attempts}/${MAX_ATTEMPTS}) to=${row.toEmail}: ${message}`);
    await db.emailOutbox.update({
      where: { id },
      data: {
        attempts,
        lastError: message.slice(0, 500),
        status: final ? "failed" : "queued",
        ...(final ? SPENT : {}),
        nextAttemptAt: new Date(Date.now() + BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)] * 60_000),
      },
    });
  }
}

/** Retry anything due. Safe to call concurrently-ish; each row is re-checked before sending. */
export async function processOutbox(limit = 25): Promise<number> {
  const due = await db.emailOutbox.findMany({
    where: { status: "queued", nextAttemptAt: { lte: new Date() } },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
  for (const r of due) await attempt(r.id);
  return due.length;
}

/**
 * Run after the response is sent. `after()` keeps serverless functions alive until the work finishes;
 * outside a request scope (scripts, tests) it throws, so fall back to a plain background promise.
 */
function background(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    void task();
  }
}

/** Queue + try once immediately in the background. Never throws and never blocks the request. */
export function sendTemplate<T extends TemplateName>(to: string, name: T, data: Parameters<(typeof templates)[T]>[0], dedupeKey?: string): void {
  background(async () => {
    try {
      const rendered = (templates[name] as (d: typeof data) => Rendered)(data);
      const id = await enqueue({ to, template: name, rendered, dedupeKey });
      if (id) await attempt(id);
    } catch (e) {
      console.error("[email] send failed unexpectedly", e);
    }
  });
}

export type NotifyCategory = keyof EmailPrefs;

/** Send to a user respecting their notification preferences. Security/membership mail uses sendTemplate directly. */
export async function notifyUser<T extends TemplateName>(
  userId: string,
  category: NotifyCategory,
  name: T,
  build: (user: { name: string }) => Parameters<(typeof templates)[T]>[0],
  dedupeKey?: string,
) {
  // Registered synchronously so the lookup + send is covered by after(), not cut off when the function freezes.
  background(async () => {
    try {
      const u = await db.user.findUnique({ where: { id: userId }, include: { profile: true } });
      if (!u || u.accountStatus !== "active" || !u.emailVerifiedAt) return;
      const prefs = { ...DEFAULT_EMAIL_PREFS, ...parseJson<Partial<EmailPrefs>>(u.emailPrefs, {}) };
      if (!prefs[category]) return;
      const rendered = (templates[name] as (d: ReturnType<typeof build>) => Rendered)(build({ name: u.profile?.displayName ?? "there" }));
      const id = await enqueue({ to: u.email, template: name, rendered, dedupeKey });
      if (id) await attempt(id);
    } catch (e) {
      console.error("[email] notifyUser failed", e);
    }
  });
}

export { templates };
