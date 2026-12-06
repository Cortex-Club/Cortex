import { appUrl } from "../utils";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type Rendered = { subject: string; html: string; text: string };

function layout(opts: { title: string; paragraphs: string[]; cta?: { label: string; url: string }; footnote?: string }): { html: string; text: string } {
  const { title, paragraphs, cta, footnote } = opts;
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6;color:#2a2a2a">${p}</p>`).join("");
  const button = cta
    ? `<p style="margin:22px 0"><a href="${esc(cta.url)}" style="background:#D6002F;color:#fff;text-decoration:none;padding:12px 22px;font-weight:600;font-size:14px;display:inline-block">${esc(cta.label)}</a></p>
       <p style="margin:0 0 14px;font-size:12px;color:#777">If the button does not work, open: ${esc(cta.url)}</p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f2f2f2;font-family:Inter,Segoe UI,Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-top:3px solid #D6002F">
    <tr><td style="padding:22px 28px 6px;font-weight:800;letter-spacing:.18em;font-size:15px;color:#090909">CORTEX <span style="color:#D6002F">/</span> <span style="font-weight:500;font-size:11px;letter-spacing:.12em;color:#666">AI-FOCUSED SOCIETY</span></td></tr>
    <tr><td style="padding:10px 28px 6px"><h1 style="margin:0 0 16px;font-size:20px;color:#090909">${esc(title)}</h1>${body}${button}</td></tr>
    <tr><td style="padding:14px 28px 24px;font-size:12px;color:#888;border-top:1px solid #eee">${footnote ?? "You are receiving this because of your CORTEX account."}</td></tr>
  </table></td></tr></table></body></html>`;
  // Plain text keeps line breaks, a blank line between paragraphs, and real characters (not &amp;).
  const plain = (p: string) => p.replace(/<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const text = [title, "", paragraphs.map(plain).join("\n\n"), cta ? `\n${cta.label}: ${cta.url}` : ""].join("\n");
  return { html, text };
}

const prefsNote = `Manage email preferences in your <a href="${appUrl()}/dashboard/settings/notifications" style="color:#D6002F">account settings</a>.`;

export const templates = {
  verifyEmail: (d: { name: string; url: string }): Rendered => ({
    subject: "Verify your CORTEX email address",
    ...layout({ title: "Confirm your email", paragraphs: [`Hi ${esc(d.name)},`, "Welcome to CORTEX. Please confirm your email address to activate your account. This link expires in 24 hours.", "If you did not create a CORTEX account, ignore this email; the account stays inactive and nobody can use your address."], cta: { label: "Verify email", url: d.url } }),
  }),
  resetPassword: (d: { name: string; url: string }): Rendered => ({
    subject: "Reset your CORTEX password",
    ...layout({ title: "Reset your password", paragraphs: [`Hi ${esc(d.name)},`, "We received a request to reset your password. The link below is valid for one hour. If this was not you, you can ignore this email."], cta: { label: "Choose a new password", url: d.url } }),
  }),
  applicationReceived: (d: { name: string }): Rendered => ({
    subject: "We received your CORTEX membership application",
    ...layout({ title: "Application received", paragraphs: [`Hi ${esc(d.name)},`, "Your membership application is in for this audition round. CORTEX will contact you about audition arrangements and the selection outcome."], cta: { label: "View application status", url: `${appUrl()}/join` } }),
  }),
  applicationDecision: (d: { name: string; approved: boolean; note?: string | null }): Rendered => ({
    subject: d.approved ? "Welcome to CORTEX — membership approved" : "Update on your CORTEX membership application",
    ...layout({
      title: d.approved ? "You are now a CORTEX member" : "Your application was not approved",
      paragraphs: [
        `Hi ${esc(d.name)},`,
        d.approved
          ? "Your application has been approved. You can now publish articles, suggest challenges, create teams and collaborate with other members."
          : "Thank you for applying. After review, we are unable to approve your application at this time.",
        ...(d.note ? [`<em>Reviewer note:</em> ${esc(d.note)}`] : []),
      ],
      cta: { label: d.approved ? "Open your dashboard" : "View your application", url: `${appUrl()}${d.approved ? "/dashboard" : "/join"}` },
    }),
  }),
  eventRegistration: (d: { name: string; event: string; startsAt: string; code: string; waitlisted: boolean; url: string; meetingUrl?: string | null }): Rendered => ({
    subject: `${d.waitlisted ? "Waitlist" : "Registration confirmed"}: ${d.event}`,
    ...layout({
      title: d.waitlisted ? "You are on the event waitlist" : "Your event place is confirmed",
      paragraphs: [`Hi ${esc(d.name)},`, `Your ${d.waitlisted ? "waitlist request" : "registration"} for <strong>${esc(d.event)}</strong> is recorded.`, `When: ${esc(d.startsAt)}`, ...(d.meetingUrl ? [`Join online: <a href="${esc(d.meetingUrl)}">${esc(d.meetingUrl)}</a>`] : []), `Reference code: <strong>${esc(d.code)}</strong>`],
      cta: { label: "View event details", url: d.url },
      footnote: "You registered for this event on CORTEX. Keep your reference code for check-in.",
    }),
  }),
  eventConfirmSeat: (d: { name: string; event: string; url: string }): Rendered => ({
    subject: `Confirm your place: ${d.event}`,
    ...layout({
      title: "Confirm your event place",
      paragraphs: [`Hi ${esc(d.name)},`, `Someone registered this address for <strong>${esc(d.event)}</strong>. Your place is not held until you confirm it.`, "If this was not you, ignore this email; nothing else happens."],
      cta: { label: "Confirm my place", url: d.url },
      footnote: "You (or someone using your address) registered for this event on CORTEX.",
    }),
  }),
  newQuestion: (d: { name: string; asker: string; post: string; excerpt: string; url: string }): Rendered => ({
    subject: `New question on “${d.post}”`,
    ...layout({ title: "Someone asked a question on your article", paragraphs: [`Hi ${esc(d.name)},`, `<strong>${esc(d.asker)}</strong> asked on “${esc(d.post)}”:`, `<blockquote style="margin:0;padding:8px 14px;border-left:3px solid #D6002F;background:#fafafa">${esc(d.excerpt)}</blockquote>`], cta: { label: "View discussion", url: d.url }, footnote: prefsNote }),
  }),
  newReply: (d: { name: string; replier: string; post: string; excerpt: string; url: string; what: string }): Rendered => ({
    subject: `New reply to your ${d.what} on “${d.post}”`,
    ...layout({ title: `New reply to your ${d.what}`, paragraphs: [`Hi ${esc(d.name)},`, `<strong>${esc(d.replier)}</strong> replied on “${esc(d.post)}”:`, `<blockquote style="margin:0;padding:8px 14px;border-left:3px solid #D6002F;background:#fafafa">${esc(d.excerpt)}</blockquote>`], cta: { label: "View discussion", url: d.url }, footnote: prefsNote }),
  }),
  teamJoinRequest: (d: { name: string; requester: string; team: string; message?: string | null; url: string }): Rendered => ({
    subject: `${d.requester} wants to join ${d.team}`,
    ...layout({ title: "New join request", paragraphs: [`Hi ${esc(d.name)},`, `<strong>${esc(d.requester)}</strong> asked to join your team <strong>${esc(d.team)}</strong>.`, ...(d.message ? [`“${esc(d.message)}”`] : [])], cta: { label: "Review request", url: d.url }, footnote: prefsNote }),
  }),
  teamRequestDecision: (d: { name: string; team: string; accepted: boolean; url: string }): Rendered => ({
    subject: d.accepted ? `You have joined ${d.team}` : `Update on your request to join ${d.team}`,
    ...layout({ title: d.accepted ? "Request accepted" : "Request declined", paragraphs: [`Hi ${esc(d.name)},`, d.accepted ? `You are now a member of <strong>${esc(d.team)}</strong>.` : `Your request to join <strong>${esc(d.team)}</strong> was not accepted.`], cta: { label: "View team", url: d.url }, footnote: prefsNote }),
  }),
  teamInvite: (d: { name: string; inviter: string; team: string; url: string }): Rendered => ({
    subject: `${d.inviter} invited you to ${d.team}`,
    ...layout({ title: "You have been invited to a team", paragraphs: [`Hi ${esc(d.name)},`, `<strong>${esc(d.inviter)}</strong> invited you to join <strong>${esc(d.team)}</strong>.`], cta: { label: "View invitation", url: d.url }, footnote: prefsNote }),
  }),
  teamUpdate: (d: { name: string; team: string; update: string; url: string }): Rendered => ({
    subject: `Update from ${d.team}`,
    ...layout({ title: `Update from ${d.team}`, paragraphs: [`Hi ${esc(d.name)},`, esc(d.update)], cta: { label: "View team", url: d.url }, footnote: prefsNote }),
  }),
  announcement: (d: { name: string; title: string; body: string }): Rendered => ({
    subject: `CORTEX: ${d.title}`,
    ...layout({ title: d.title, paragraphs: [`Hi ${esc(d.name)},`, ...d.body.split(/\n{2,}/).map((p) => esc(p).replace(/\n/g, "<br>"))], cta: { label: "Open CORTEX", url: appUrl() }, footnote: prefsNote }),
  }),
  // A message an admin writes on /admin/emails, to one person or to many.
  message: (d: { name: string; subject: string; body: string }): Rendered => ({
    subject: d.subject,
    ...layout({ title: d.subject, paragraphs: [`Hi ${esc(d.name)},`, ...d.body.split(/\n{2,}/).map((p) => esc(p).replace(/\n/g, "<br>"))], cta: { label: "Open CORTEX", url: appUrl() }, footnote: prefsNote }),
  }),
  moderationAction: (d: { name: string; subject: string; message: string }): Rendered => ({
    subject: d.subject,
    ...layout({ title: d.subject, paragraphs: [`Hi ${esc(d.name)},`, esc(d.message)], cta: { label: "Open CORTEX", url: appUrl() }, footnote: prefsNote }),
  }),
  newSignIn: (d: { name: string; device: string; when: string }): Rendered => ({
    subject: "New sign-in to your CORTEX account",
    ...layout({
      title: "New sign-in",
      paragraphs: [`Hi ${esc(d.name)},`, `Your account was just signed in to from <b>${esc(d.device)}</b> on ${esc(d.when)}.`, "If this was you, there is nothing to do. If it was not, reset your password now (that signs out every device), then turn on two-factor login in Settings."],
      cta: { label: "Reset my password", url: `${appUrl()}/forgot-password` },
      footnote: "Security notices are always sent, whatever your email preferences.",
    }),
  }),
};

export type TemplateName = keyof typeof templates;
