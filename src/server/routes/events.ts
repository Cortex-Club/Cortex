import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, can, type Viewer } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { audit } from "@/lib/audit";
import { sendTemplate } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { appUrl, parseJson, slugify, toList, uniqueSlug } from "@/lib/utils";
import { body, clientIp, need, router } from "../core";

type RegistrationField = { key: string; label: string; required: boolean };
const emptyToNull = z.string().trim().transform((s) => s || null).nullable().optional();
const dateTime = z.string().datetime({ offset: true }).transform((value) => new Date(value)).nullable().optional();
const mediaUrl = z.string().trim().max(300).transform((s) => s || null).nullable().optional()
  .refine((s) => s == null || /^\/media\/[a-zA-Z0-9_-]+\.(png|jpg|webp|gif)$/.test(s), "Choose an uploaded CORTEX image.");
const httpsUrl = z.string().trim().max(500).transform((s) => s || null).nullable().optional()
  .refine((s) => s == null || (s.startsWith("https://") && z.string().url().safeParse(s).success), "Use a full HTTPS URL.");

const eventSchema = z.object({
  title: z.string().trim().min(3).max(140),
  slug: z.string().trim().max(90).optional().default(""),
  category: z.string().trim().min(2).max(40).default("Event"),
  summary: z.string().trim().min(10).max(300),
  description: z.string().trim().min(10).max(10000),
  coverImage: mediaUrl,
  photos: z.array(z.string().trim().regex(/^\/media\/[a-zA-Z0-9_-]+\.(png|jpg|webp|gif)$/, "Choose uploaded CORTEX images.")).max(60).default([]),
  startsAt: z.string().datetime({ offset: true }).transform((value) => new Date(value)),
  endsAt: dateTime,
  timezone: z.string().trim().min(3).max(80).default("Asia/Kolkata").refine((zone) => { try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; } }, "Enter a valid timezone, such as Asia/Kolkata."),
  venue: emptyToNull,
  meetingUrl: httpsUrl,
  agenda: z.array(z.string().trim().min(1).max(160)).max(16).default([]),
  registrationQuestions: z.string().max(1200).default(""),
  capacity: z.number().int().min(1).max(100000).nullable().optional(),
  registrationOpensAt: dateTime,
  registrationClosesAt: dateTime,
  registrationOpen: z.boolean().default(true),
  allowWaitlist: z.boolean().default(true),
  published: z.boolean().default(false),
  featured: z.boolean().default(false),
  showAttendeeCount: z.boolean().default(false),
  buttonLabel: z.string().trim().min(2).max(40).default("Register for event"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#D6002F"),
}).superRefine((d, ctx) => {
  if (d.endsAt && d.endsAt <= d.startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End must be after start." });
  if (d.registrationOpensAt && d.registrationClosesAt && d.registrationClosesAt <= d.registrationOpensAt) ctx.addIssue({ code: "custom", path: ["registrationClosesAt"], message: "Registration must close after it opens." });
  if (d.registrationOpensAt && d.registrationOpensAt >= d.startsAt) ctx.addIssue({ code: "custom", path: ["registrationOpensAt"], message: "Registration must open before the event starts." });
  if (d.registrationClosesAt && d.registrationClosesAt > d.startsAt) ctx.addIssue({ code: "custom", path: ["registrationClosesAt"], message: "Registration must close by the event start time." });
});

function fieldsFromLines(raw: string): RegistrationField[] {
  return raw.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && line.replace(/\s*\*$/, "").trim()).slice(0, 10).map((line, i) => ({ key: `q${i + 1}`, label: line.replace(/\s*\*$/, "").slice(0, 100), required: /\*$/.test(line) }));
}

type EventRow = Awaited<ReturnType<typeof db.event.findFirstOrThrow>>;
/** Public shape: no creator id, and the meeting link only for people allowed to join (see canSeeMeeting). */
function serializeEvent({ createdById: _creator, meetingUrl, ...event }: EventRow, showMeeting = false) {
  return { ...event, meetingUrl: showMeeting ? meetingUrl : null, online: !!meetingUrl, agenda: parseJson<string[]>(event.agenda, []), photos: parseJson<string[]>(event.photos, []), registrationFields: parseJson<RegistrationField[]>(event.registrationFields, []) };
}

/** The meeting link is for confirmed attendees and event managers; everyone else gets it by email on registering. */
export async function canSeeMeeting(viewer: Viewer | null, eventId: string) {
  if (!viewer) return false;
  if (can(viewer, "event.manage")) return true;
  return !!(await db.eventRegistration.findFirst({ where: { eventId, userId: viewer.id, status: "confirmed" }, select: { id: true } }));
}

export const events = router();
export const adminEvents = router();

events.get("/", async (c) => {
  const now = new Date();
  const rows = await db.event.findMany({ where: { published: true, archived: false, startsAt: { gte: now } }, orderBy: [{ featured: "desc" }, { startsAt: "asc" }], take: 50, include: { _count: { select: { registrations: { where: { status: "confirmed" } } } } } });
  return c.json({ items: rows.map((e) => ({ ...serializeEvent(e), registrationCount: e._count.registrations })) });
});

events.get("/:slug", async (c) => {
  const e = await db.event.findFirst({ where: { slug: c.req.param("slug"), published: true, archived: false }, include: { _count: { select: { registrations: { where: { status: "confirmed" } } } } } });
  if (!e) throw new HttpError(404, "Event not found.");
  return c.json({ event: { ...serializeEvent(e, await canSeeMeeting(c.get("viewer"), e.id)), registrationCount: e._count.registrations } });
});

events.post("/:slug/register", async (c) => {
  const viewer = c.get("viewer");
  const e = await db.event.findFirst({ where: { slug: c.req.param("slug"), published: true, archived: false }, include: { _count: { select: { registrations: { where: { status: "confirmed" } } } } } });
  if (!e) throw new HttpError(404, "Event not found.");
  const d = await body(c, z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().email().max(200).transform((v) => v.toLowerCase()), answers: z.record(z.string(), z.string().trim().max(1200)).default({}), consent: z.literal(true, { error: "Please confirm that CORTEX can use these details for event coordination." }) }));
  const associatedUser = viewer?.emailVerified && !viewer.suspended ? viewer : null;
  if (associatedUser && d.email !== associatedUser.email.toLowerCase()) throw new HttpError(422, "Use the verified email address on your CORTEX account.", { email: "Use your account email." });
  await rateLimit(`event-register:${e.id}:${clientIp(c)}`, 20, 60 * 60_000, "Too many registration attempts. Please try again later.");
  // Cap how many addresses one IP can register across all events, so the form cannot be used to spam strangers.
  await rateLimit(`event-register-ip:${clientIp(c)}`, 40, 60 * 60_000, "Too many registration attempts. Please try again later.");
  // An address that a verified CORTEX account owns can only be registered by that account, signed in. (Whether an
  // email has an account is already visible from sign-up, so this message reveals nothing new.)
  if (!associatedUser) {
    const owner = await db.user.findFirst({ where: { email: d.email, emailVerifiedAt: { not: null } }, select: { id: true } });
    if (owner && owner.id !== viewer?.id) throw new HttpError(409, "This email belongs to a CORTEX account. Sign in to register with it.", { email: "Sign in to use this email." });
  }
  const now = new Date();
  if (!e.registrationOpen || e.startsAt <= now || (e.registrationOpensAt && e.registrationOpensAt > now) || (e.registrationClosesAt && e.registrationClosesAt <= now)) throw new HttpError(409, "Registration is not open for this event.");

  const questions = parseJson<RegistrationField[]>(e.registrationFields, []);
  const answers: Record<string, string> = {};
  for (const question of questions) {
    const answer = (d.answers[question.key] ?? "").trim();
    if (question.required && !answer) throw new HttpError(422, "Please answer the required registration questions.", { [`answers.${question.key}`]: "This answer is required." });
    if (answer) answers[question.key] = answer;
  }
  try {
    const registration = await db.$transaction(async (tx) => {
      // Serialise registrations per event: without this row lock, two requests can both count "one seat left".
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${e.id} FOR UPDATE`;
      const previousByEmail = await tx.eventRegistration.findUnique({ where: { eventId_email: { eventId: e.id, email: d.email } } });
      const previousByUser = associatedUser ? await tx.eventRegistration.findUnique({ where: { eventId_userId: { eventId: e.id, userId: associatedUser.id } } }) : null;
      if (previousByEmail && previousByUser && previousByEmail.id !== previousByUser.id) throw new HttpError(409, "An event registration already exists for this account or email.");
      const previous = previousByUser ?? previousByEmail;
      // Capacity first: otherwise a full event would tell anyone whether a given email had registered.
      const current = await tx.eventRegistration.count({ where: { eventId: e.id, status: "confirmed" } });
      const full = e.capacity !== null && current >= e.capacity;
      if (full && !e.allowWaitlist) throw new HttpError(409, "This event has reached capacity.");
      // An unconfirmed guest row may be re-submitted, so a stranger's typo or junk entry never blocks the real owner.
      if (previous && previous.status !== "cancelled" && previous.status !== "pending") throw new HttpError(409, "This email is already registered for this event.");
      // Guests never proved they own the address: their row is "pending" and holds no seat until they click the
      // emailed link (POST /confirm), so made-up addresses cannot fill an event. A pending row keeps its code, so a
      // re-submission never invalidates a link the owner already has.
      const status = associatedUser ? (full ? "waitlisted" : "confirmed") : "pending";
      const code = previous?.status === "pending" ? previous.code : randomToken(9);
      // Re-registering after a cancellation never detaches the registration from its account.
      const data = { userId: associatedUser?.id ?? previous?.userId ?? null, name: d.name, email: d.email, answers: JSON.stringify(answers), code, status };
      return previous
        ? tx.eventRegistration.update({ where: { id: previous.id }, data })
        : tx.eventRegistration.create({ data: { ...data, eventId: e.id } });
    });
    // Guests never prove they own the address, so cap the confirmation mail one address can receive per day.
    // Only successful registrations are charged, and hitting the cap skips the email, never the registration,
    // so a stranger cannot use someone's address to lock them out of registering.
    const mail = !!associatedUser || await rateLimit(`event-register-email:${d.email}`, 5, 24 * 60 * 60_000).then(() => true, () => false);
    if (mail && registration.status === "pending") sendTemplate(d.email, "eventConfirmSeat", { name: d.name, event: e.title, url: `${appUrl()}/events/confirm?token=${registration.code}` });
    else if (mail) sendSeatMail(e, registration);
    // The code is the confirmation secret for a pending guest: it goes only to their inbox, never in this response.
    return c.json({ ok: true, code: registration.status === "pending" ? null : registration.code, status: registration.status, confirmationSent: mail && !!process.env.SMTP_HOST }, 201);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (typeof err === "object" && err !== null && "code" in err && err.code === "P2002") throw new HttpError(409, "This email is already registered for this event.");
    throw err;
  }
});

function sendSeatMail(e: { title: string; slug: string; startsAt: Date; timezone: string; meetingUrl: string | null }, r: { id: string; name: string; email: string; code: string; status: string }) {
  sendTemplate(r.email, "eventRegistration", { name: r.name, event: e.title, startsAt: e.startsAt.toLocaleString("en-IN", { timeZone: e.timezone, dateStyle: "long", timeStyle: "short" }), code: r.code, waitlisted: r.status === "waitlisted", url: `${appUrl()}/events/${e.slug}`, meetingUrl: r.status === "confirmed" ? e.meetingUrl : null }, `event-registration:${r.id}:${r.code}`);
}

// A guest clicked the link in their confirmation email: only now do they take a seat (or a waitlist place).
events.post("/confirm", async (c) => {
  const { token } = await body(c, z.object({ token: z.string().min(8).max(64) }));
  await rateLimit(`event-confirm:${clientIp(c)}`, 30, 60 * 60_000, "Too many attempts. Please try again later.");
  const r = await db.eventRegistration.findUnique({ where: { code: token }, include: { event: true } });
  const e = r?.event;
  const now = new Date();
  // Same gates as registering: a closed, unpublished or started event takes no new confirmations.
  if (!r || !e || r.status !== "pending" || e.archived || !e.published || !e.registrationOpen || e.startsAt <= now || (e.registrationClosesAt && e.registrationClosesAt <= now)) throw new HttpError(400, "This confirmation link is invalid, already used, or registration has closed.");
  const status = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${e.id} FOR UPDATE`; // same lock as registering
    const now = await tx.eventRegistration.findUnique({ where: { id: r.id }, select: { status: true } });
    if (now?.status !== "pending") throw new HttpError(400, "This confirmation link is invalid, already used, or the event has started.");
    const current = await tx.eventRegistration.count({ where: { eventId: e.id, status: "confirmed" } });
    const full = e.capacity !== null && current >= e.capacity;
    if (full && !e.allowWaitlist) throw new HttpError(409, "Sorry, this event filled up before you confirmed.");
    const s = full ? "waitlisted" : "confirmed";
    await tx.eventRegistration.update({ where: { id: r.id }, data: { status: s } });
    return s;
  });
  sendSeatMail(e, { ...r, status });
  return c.json({ ok: true, status, code: r.code, event: { title: e.title, slug: e.slug } });
});

adminEvents.get("/", async (c) => {
  const v = c.get("viewer");
  if (!v?.perms.has("event.manage") && !v?.perms.has("event.registrations.view")) throw new HttpError(403, "You do not have permission to view events.");
  const rows = await db.event.findMany({ where: { archived: false }, orderBy: [{ startsAt: "desc" }], include: { _count: { select: { registrations: true } } } });
  return c.json({ items: rows.map((e) => ({ ...serializeEvent(e, true), registrations: e._count.registrations })) });
});

adminEvents.get("/:id/registrations", async (c) => {
  need(c, "event.registrations.view");
  const event = await db.event.findUnique({ where: { id: c.req.param("id") } });
  if (!event) throw new HttpError(404, "Event not found.");
  const rows = await db.eventRegistration.findMany({ where: { eventId: event.id }, orderBy: [{ status: "asc" }, { createdAt: "asc" }] });
  // A pending code is the guest's confirmation secret: staff see it only once the guest has confirmed.
  return c.json({ items: rows.map((r) => ({ ...r, code: r.status === "pending" ? null : r.code, answers: parseJson<Record<string, string>>(r.answers, {}) })) });
});

adminEvents.get("/:id/registrations.csv", async (c) => {
  need(c, "event.registrations.view");
  const event = await db.event.findUnique({ where: { id: c.req.param("id") } });
  if (!event) throw new HttpError(404, "Event not found.");
  const rows = await db.eventRegistration.findMany({ where: { eventId: event.id }, orderBy: { createdAt: "asc" } });
  // Spreadsheets run cells starting with = + - @ (and tab / carriage return before them) as formulas.
  const quote = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? "'" : "") + value.replace(/"/g, '""')}"`;
  const csv = ["Name,Email,Status,Registration code,Registered at,Answers", ...rows.map((r) => [r.name, r.email, r.status, r.status === "pending" ? "" : r.code, r.createdAt.toISOString(), JSON.stringify(parseJson<Record<string, string>>(r.answers, {}))].map(quote).join(","))].join("\r\n");
  c.header("Content-Type", "text/csv; charset=utf-8");
  c.header("Content-Disposition", `attachment; filename="${event.slug}-registrations.csv"`);
  return c.body(csv);
});

adminEvents.post("/", async (c) => {
  const v = need(c, "event.manage");
  const d = await body(c, eventSchema);
  const slugBase = slugify(d.slug || d.title);
  if (!slugBase) throw new HttpError(422, "Add a URL-friendly event title or slug.");
  const slug = await uniqueSlug(slugBase, async (s) => s === "confirm" || !!(await db.event.findUnique({ where: { slug: s } }))); // /events/confirm is a page
  const { registrationQuestions, ...eventData } = d;
  const event = await db.event.create({ data: { ...eventData, slug, agenda: toList(d.agenda), photos: JSON.stringify(d.photos), registrationFields: JSON.stringify(fieldsFromLines(registrationQuestions)), capacity: d.capacity ?? null, createdById: v.id } });
  await audit(v.id, "event.create", { type: "event", id: event.id }, { title: event.title, published: event.published });
  return c.json({ ok: true, id: event.id, slug: event.slug }, 201);
});

adminEvents.put("/:id", async (c) => {
  const v = need(c, "event.manage");
  const d = await body(c, eventSchema);
  const current = await db.event.findUnique({ where: { id: c.req.param("id") } });
  if (!current || current.archived) throw new HttpError(404, "Event not found.");
  if (d.capacity !== null && d.capacity !== undefined) {
    const confirmed = await db.eventRegistration.count({ where: { eventId: current.id, status: "confirmed" } });
    if (d.capacity < confirmed) throw new HttpError(409, `Capacity cannot be lower than the ${confirmed} confirmed registrations.`, { capacity: "Below current attendance." });
  }
  const slugBase = slugify(d.slug || d.title);
  if (!slugBase) throw new HttpError(422, "Add a URL-friendly event title or slug.");
  const slug = await uniqueSlug(slugBase, async (s) => s === "confirm" || (s !== current.slug && !!(await db.event.findUnique({ where: { slug: s } }))));
  const { registrationQuestions, ...eventData } = d;
  const event = await db.event.update({ where: { id: current.id }, data: { ...eventData, slug, agenda: toList(d.agenda), photos: JSON.stringify(d.photos), registrationFields: JSON.stringify(fieldsFromLines(registrationQuestions)), capacity: d.capacity ?? null } });
  await audit(v.id, "event.update", { type: "event", id: event.id }, { title: event.title, published: event.published });
  return c.json({ ok: true, id: event.id, slug: event.slug });
});

adminEvents.post("/:id/archive", async (c) => {
  const v = need(c, "event.manage");
  const event = await db.event.update({ where: { id: c.req.param("id") }, data: { archived: true, published: false, registrationOpen: false } }).catch(() => null);
  if (!event) throw new HttpError(404, "Event not found.");
  await audit(v.id, "event.archive", { type: "event", id: event.id }, { title: event.title });
  return c.json({ ok: true });
});

adminEvents.post("/:id/registrations/:registrationId/cancel", async (c) => {
  const v = need(c, "event.registrations.manage");
  const eventId = c.req.param("id");
  const registrationId = c.req.param("registrationId");
  const registration = await db.eventRegistration.findFirst({ where: { id: registrationId, eventId } });
  if (!registration) throw new HttpError(404, "Registration not found.");
  if (registration.status === "cancelled") throw new HttpError(409, "This registration is already cancelled.");
  const promote = registration.status === "confirmed";
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`; // same lock as registering
    await tx.eventRegistration.update({ where: { id: registration.id }, data: { status: "cancelled" } });
    if (promote) {
      const next = await tx.eventRegistration.findFirst({ where: { eventId, status: "waitlisted" }, orderBy: { createdAt: "asc" } });
      if (next) await tx.eventRegistration.update({ where: { id: next.id }, data: { status: "confirmed" } });
    }
  });
  await audit(v.id, "event.registration.cancel", { type: "registration", id: registration.id }, { eventId });
  return c.json({ ok: true });
});
