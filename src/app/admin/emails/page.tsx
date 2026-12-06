import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { DAILY_LIMIT, sentLastDay } from "@/lib/email";
import { Act } from "@/components/ui/act";
import { AutoForm } from "@/components/ui/auto-form";
import { LiveFilters } from "@/components/ui/live-filters";
import { Pagination, fmtDateTime } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Email" };

/** Every email the site sends by itself: when, to whom, and whether people can turn it off in their settings. */
const AUTOMATIC: { key: string; when: string; to: string; optOut?: string }[] = [
  { key: "verifyEmail", when: "An account is created, or a new verification link is asked for", to: "The new account" },
  { key: "resetPassword", when: "Someone uses Forgot password", to: "That account" },
  { key: "newSignIn", when: "A sign-in from a device the account hasn't used before", to: "That account" },
  { key: "applicationReceived", when: "Someone applies for membership", to: "The applicant" },
  { key: "applicationDecision", when: "An application is approved or declined", to: "The applicant" },
  { key: "eventRegistration", when: "Someone registers for an event or joins its waitlist", to: "The attendee" },
  { key: "eventConfirmSeat", when: "A guest registers without an account and must confirm the seat", to: "The guest" },
  { key: "newQuestion", when: "Someone asks a question on an article", to: "The author", optOut: "Discussions" },
  { key: "newReply", when: "Someone replies to a question or comment", to: "The person replied to", optOut: "Discussions" },
  { key: "teamInvite", when: "A team invites someone", to: "The invited person", optOut: "Teams" },
  { key: "teamJoinRequest", when: "Someone asks to join a team", to: "The team owner", optOut: "Teams" },
  { key: "teamRequestDecision", when: "A join request is accepted or declined", to: "The person who asked", optOut: "Teams" },
  { key: "teamUpdate", when: "A team posts an update", to: "Team members", optOut: "Teams" },
  { key: "announcement", when: "An announcement is published with “email” ticked", to: "Every verified user", optOut: "Announcements" },
  { key: "moderationAction", when: "An account is restricted or restored, 2FA is reset, or content is removed", to: "That person", optOut: "Moderation (content only)" },
  { key: "message", when: "An admin sends one from this page", to: "Whoever was picked", optOut: "Announcements (groups only)" },
];
const STATUSES = ["queued", "sent", "failed"];

export default async function Emails({ searchParams }: { searchParams: Promise<{ page?: string; q?: string; template?: string; status?: string }> }) {
  const v = await getViewer();
  if (!v?.roles.includes("admin")) notFound(); // Email is for Administrators only
  const { q: rawQ, template, status, page: rawPage } = await searchParams;
  const q = rawQ?.trim() || undefined;
  const page = Math.max(1, Number(rawPage) || 1);
  const where: Prisma.EmailOutboxWhereInput = {
    ...(q ? { OR: [{ toEmail: { contains: q, mode: "insensitive" } }, { subject: { contains: q, mode: "insensitive" } }] } : {}),
    ...(template ? { template } : {}),
    ...(status ? { status } : {}),
  };
  const verified = { accountStatus: "active", emailVerifiedAt: { not: null } };
  const [rows, total, lastDay, queued, failed, byTemplate, members, pending, everyone] = await Promise.all([
    // Never the body: verification and reset emails carry live sign-in links.
    db.emailOutbox.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50, select: { id: true, toEmail: true, template: true, subject: true, status: true, attempts: true, lastError: true, createdAt: true, sentAt: true } }),
    db.emailOutbox.count({ where }),
    sentLastDay(),
    db.emailOutbox.count({ where: { status: "queued" } }),
    db.emailOutbox.count({ where: { status: "failed" } }),
    db.emailOutbox.groupBy({ by: ["template"], where: { createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } }, _count: true }),
    db.user.count({ where: { ...verified, membershipStatus: "approved" } }),
    db.user.count({ where: { ...verified, membershipStatus: "pending" } }),
    db.user.count({ where: verified }),
  ]);
  const used = Object.fromEntries(byTemplate.map((t) => [t.template, t._count]));
  const left = Math.max(0, DAILY_LIMIT - lastDay);

  return (
    <div className="stack">
      <h1 className="admin-title">Email</h1>
      <details className="how"><summary>How this works</summary><p>Every email the site sends goes through a queue and is listed in the log at the bottom, newest first, with times in IST. A failed send is retried 6 times (after 1, 5, 15, 60, 240 and 720 minutes) before it is marked failed. Message bodies are never shown, because some carry sign-in links.</p></details>

      {!process.env.SMTP_HOST && <p className="small"><b>Sending isn&rsquo;t set up on this server.</b> <span className="muted">Emails are only written to the server log until SMTP settings are added.</span></p>}
      <dl className="keynums">
        <div className="keynum"><dd><b>{lastDay}</b> <small className="muted">/ {DAILY_LIMIT}</small></dd><dt>Sent in the last 24 hours</dt></div>
        <div className="keynum"><dd><b>{left}</b></dd><dt>Left before the daily limit</dt></div>
        <div className="keynum"><dd><b>{queued}</b></dd><dt>Waiting to send</dt></div>
        <div className="keynum"><dd><b>{failed}</b></dd><dt>Failed</dt></div>
      </dl>

      <section className="card stack">
        <h2>Send an email</h2>
        <p className="small muted">Groups only include verified, active accounts that haven&rsquo;t turned off announcement emails, except pending applicants, who always get mail about their application. One person gets it even if they have. {left} more can go out today.</p>
        <AutoForm url="/api/admin/emails/send" submitLabel="Send email" reset refresh successMessage="Queued. It appears in the log below." initial={{ audience: "one" }}
          fields={[
            { name: "audience", label: "Send to", type: "select", options: [
              { value: "one", label: "One person" },
              { value: "members", label: `All Community members (${members})` },
              { value: "pending", label: `Pending applicants (${pending})` },
              { value: "everyone", label: `Everyone with an account (${everyone})` },
            ] },
            { name: "to", label: "Their account email", type: "email", help: "Only for “One person”." },
            { name: "subject", label: "Subject", required: true, max: 140 },
            { name: "body", label: "Message", type: "textarea", rows: 6, required: true, max: 8000, help: "Plain text. A blank line starts a new paragraph. It begins with “Hi <their name>,”." },
            { name: "confirm", label: "Yes, email the whole group now. This can’t be undone.", type: "checkbox", help: "Needed only when sending to a group." },
          ]} />
      </section>

      <section className="card stack">
        <h2>Sending limits</h2>
        <ul className="small">
          <li>The site stops a send that would go over <b>{DAILY_LIMIT} emails in 24 hours</b>. That matches Brevo&rsquo;s free plan (300 a day; Brevo won&rsquo;t send more than that). If you move to a paid Brevo plan, set <span className="mono">EMAIL_DAILY_LIMIT</span> in Vercel to the new number.</li>
          <li>Automatic emails count toward the limit too, so leave room for sign-ups and password resets.</li>
          <li>Emails that fail are retried automatically. Waiting emails are also sent once a day at 11:30 IST, or right now with the button below.</li>
        </ul>
        <div><Act url="/api/admin/emails/retry" className="btn sm">Send waiting emails now</Act></div>
      </section>

      <section className="card stack">
        <h2>Automatic emails</h2>
        <div className="table-wrap cards"><table className="table"><thead><tr><th>Email</th><th>Sent when</th><th>To</th><th>Can be turned off</th><th>Last 30 days</th></tr></thead><tbody>
          {AUTOMATIC.map((t) => (
            <tr key={t.key}>
              <td className="mono small">{t.key}</td>
              <td className="small">{t.when}</td>
              <td className="small">{t.to}</td>
              <td className="small muted">{t.optOut ?? "No, always sent"}</td>
              <td className="small" data-label="Last 30 days">{used[t.key] ?? 0}</td>
            </tr>
          ))}
        </tbody></table></div>
      </section>

      <h2>Log</h2>
      <LiveFilters action="/admin/emails" className="filter-bar">
        <div className="filter-search">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.6" /><path d="m16 16 4.4 4.4" /></svg>
          <label htmlFor="q" className="sr-only">Search the log</label>
          <input id="q" name="q" type="search" className="input" defaultValue={q} placeholder="Search by recipient email or subject" autoComplete="off" />
        </div>
        <div className="filter-selects">
          <div className="field"><label htmlFor="template">Email</label><select id="template" name="template" className="input" defaultValue={template ?? ""}><option value="">Any</option>{AUTOMATIC.map((t) => <option key={t.key} value={t.key}>{t.key}</option>)}</select></div>
          <div className="field"><label htmlFor="status">Status</label><select id="status" name="status" className="input" defaultValue={status ?? ""}><option value="">Any</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
          {(q || template || status) && <button type="reset" className="btn sm filter-clear">Clear all</button>}
        </div>
      </LiveFilters>
      <p className="small muted">{total} {total === 1 ? "email" : "emails"}</p>
      <div className="table-wrap cards"><table className="table"><thead><tr><th>Created</th><th>To</th><th>Email</th><th>Status</th><th>Tries</th><th>Error</th></tr></thead><tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="small" style={{ whiteSpace: "nowrap" }}>{fmtDateTime(r.createdAt)}</td>
            <td className="small" style={{ overflowWrap: "anywhere" }}>{r.toEmail}</td>
            <td><span className="mono small">{r.template}</span><br /><span className="small muted">{r.subject}</span></td>
            <td><span className={`chip ${r.status === "sent" ? "on" : ""}`}>{r.status}</span>{r.sentAt && <div className="small muted">{fmtDateTime(r.sentAt)}</div>}</td>
            <td className="small" data-label="Tries">{r.attempts}</td>
            <td className="small mono muted" style={{ maxWidth: 300, overflowWrap: "anywhere" }}>{r.lastError ?? ""}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={6} className="muted">No emails match.</td></tr>}
      </tbody></table></div>
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / 50))} base="/admin/emails" params={{ q, template, status }} />
    </div>
  );
}
