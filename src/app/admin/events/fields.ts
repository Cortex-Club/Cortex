import { parseJson } from "@/lib/utils";
import type { FieldDef } from "@/components/ui/auto-form";

/** The event form, in sections. Shared by /admin/events/new and /admin/events/[id]. */
export const eventFields: FieldDef[] = [
  { section: "Basics", name: "title", label: "Event title", required: true },
  { name: "slug", label: "URL slug", help: "Leave blank to derive it from the title." },
  { name: "category", label: "Event type", required: true, placeholder: "Workshop, talk, meetup…" },
  { name: "summary", label: "Card summary", type: "textarea", rows: 2, required: true, full: true, help: "One or two lines, shown on event cards." },
  { name: "description", label: "Full description", type: "textarea", rows: 6, required: true, full: true },
  { section: "Time and place", name: "startsAt", label: "Starts", type: "datetime-local", timezoneField: "timezone", required: true },
  { name: "endsAt", label: "Ends", type: "datetime-local", timezoneField: "timezone" },
  { name: "timezone", label: "Timezone", required: true, placeholder: "Asia/Kolkata", help: "Set this before the dates and times." },
  { name: "venue", label: "Venue / room", help: "For an online-only event, leave blank and add a meeting link." },
  { name: "meetingUrl", label: "Online meeting link", type: "url", help: "HTTPS only. Shown only to confirmed attendees, on the event page and in their confirmation email." },
  { name: "agenda", label: "Agenda", type: "list", full: true, help: "Comma-separated; each item appears in order." },
  { section: "Registration", name: "registrationOpen", label: "Accept registrations on the website", type: "checkbox" },
  { name: "allowWaitlist", label: "Allow a waitlist when seats run out", type: "checkbox" },
  { name: "capacity", label: "Seats", type: "number", help: "Leave blank for unlimited." },
  { name: "buttonLabel", label: "Button text", required: true },
  { name: "registrationOpensAt", label: "Registration opens", type: "datetime-local", timezoneField: "timezone" },
  { name: "registrationClosesAt", label: "Registration closes", type: "datetime-local", timezoneField: "timezone" },
  { name: "registrationQuestions", label: "Questions for attendees", type: "textarea", rows: 4, full: true, help: "One question per line, up to 10. End a line with * to make it required." },
  { section: "Images", name: "coverImage", label: "Poster / cover", type: "image", help: "PNG, JPEG, WebP or GIF, 3 MB max." },
  { name: "photos", label: "Memories: photos from the event", type: "images", full: true, help: "Add photos after the event. They appear in “Moments we kept” on the homepage and on /memories. The first photo is the album cover (a 4:5 portrait fits best); ↖ moves a photo to first. Up to 60." },
  { section: "Visibility", name: "published", label: "Publish on the Events page", type: "checkbox" },
  { name: "featured", label: "Feature on the homepage", type: "checkbox" },
  { name: "showAttendeeCount", label: "Show the confirmed attendee count publicly", type: "checkbox" },
  { name: "accentColor", label: "Accent colour", required: true, help: "A hex colour such as #D6002F." },
];

export const newEventInitial = { category: "Event", timezone: "Asia/Kolkata", registrationOpen: true, allowWaitlist: true, published: false, featured: false, showAttendeeCount: false, buttonLabel: "Register for event", accentColor: "#D6002F" };

export function eventInitial(e: {
  title: string; slug: string; category: string; summary: string; description: string; coverImage: string | null; photos: string; startsAt: Date; endsAt: Date | null; timezone: string; venue: string | null; meetingUrl: string | null; agenda: string; registrationFields: string; capacity: number | null; registrationOpensAt: Date | null; registrationClosesAt: Date | null; registrationOpen: boolean; allowWaitlist: boolean; published: boolean; featured: boolean; showAttendeeCount: boolean; buttonLabel: string; accentColor: string;
}) {
  return { ...e, photos: parseJson<string[]>(e.photos, []), agenda: parseJson<string[]>(e.agenda, []), registrationQuestions: parseJson<{ label: string }[]>(e.registrationFields, []).map((q) => `${q.label}${(q as { required?: boolean }).required ? " *" : ""}`).join("\n") };
}

export const fmtWhen = (d: Date, timeZone: string) => new Intl.DateTimeFormat("en-IN", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(d);
