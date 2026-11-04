import nodemailer, { type Transporter } from "nodemailer";
import { db } from "../db";
import { DEFAULT_EMAIL_PREFS, type EmailPrefs } from "../constants";
import { parseJson } from "../utils";
import { templates, type Rendered, type TemplateName } from "./templates";

/**
 * Centralised email service.
 *  - Every message is written to EmailOutbox first, so a provider outage never loses mail or breaks the request.
 *  - `dedupeKey` (unique) guarantees the same logical notification is never queued twice.
 *  - Failed sends retry with backoff (see BACKOFF_MIN) via processOutbox(), run by instrumentation.ts every minute
 *    and by POST /api/cron/email.
 *  - Credentials are read from the server environment only.
 */

const MAX_ATTEMPTS = 6;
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
    await db.emailOutbox.update({ where: { id }, data: { status: "sent", sentAt: new Date(), attempts: { increment: 1 }, lastError: null } });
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

/** Queue + try once immediately in the background. Never throws and never blocks the request. */
export function sendTemplate<T extends TemplateName>(to: string, name: T, data: Parameters<(typeof templates)[T]>[0], dedupeKey?: string): void {
  void (async () => {
    try {
      const rendered = (templates[name] as (d: typeof data) => Rendered)(data);
      const id = await enqueue({ to, template: name, rendered, dedupeKey });
      if (id) await attempt(id);
    } catch (e) {
      console.error("[email] send failed unexpectedly", e);
    }
  })();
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
  try {
    const u = await db.user.findUnique({ where: { id: userId }, include: { profile: true } });
    if (!u || u.accountStatus !== "active" || !u.emailVerifiedAt) return;
    const prefs = { ...DEFAULT_EMAIL_PREFS, ...parseJson<Partial<EmailPrefs>>(u.emailPrefs, {}) };
    if (!prefs[category]) return;
    sendTemplate(u.email, name, build({ name: u.profile?.displayName ?? "there" }), dedupeKey);
  } catch (e) {
    console.error("[email] notifyUser failed", e);
  }
}

export { templates };
