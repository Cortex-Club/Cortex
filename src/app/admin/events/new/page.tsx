import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { AutoForm } from "@/components/ui/auto-form";
import { eventFields, newEventInitial } from "../fields";

export const metadata: Metadata = { title: "New event" };
export const dynamic = "force-dynamic";

export default async function NewEventPage() {
  const viewer = await getViewer();
  if (!viewer?.perms.has("event.manage")) notFound();
  return (
    <div className="stack">
      <header className="app-head">
        <Link href="/admin/events" className="back-link">← Events</Link>
        <h1>New event</h1>
        <p>It stays a draft until you tick “Publish on the Events page”.</p>
      </header>
      <AutoForm columns sticky url="/api/admin/events" submitLabel="Create event" successMessage="Event created." redirect="/admin/events/{id}" fields={eventFields} initial={newEventInitial} />
    </div>
  );
}
