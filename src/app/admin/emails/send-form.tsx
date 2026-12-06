"use client";

import { useEffect, useState } from "react";
import { AutoForm, type FieldDef } from "@/components/ui/auto-form";
import { api, ApiError } from "@/lib/api-client";
import { ACADEMIC_YEARS, BRANCHES } from "@/lib/constants";

type Opt = { value: string; label: string };
type Values = Record<string, unknown>;
const ACCOUNT_GROUPS = ["members", "pending", "everyone", "team", "division", "chapter"]; // branch and year can narrow these
const CONTENT = ["subject", "body", "confirm"]; // everything else decides who gets it

/** "Send an email": only the fields that apply, a live count of who gets it, a test copy to yourself, and a saved draft. */
export function SendEmail({ draft, initial, reused, audiences, events, teams, divisions, chapters }: {
  draft: string; initial: Values; reused: boolean; audiences: Opt[]; events: Opt[]; teams: Opt[]; divisions: Opt[]; chapters: Opt[];
}) {
  const [vals, setVals] = useState<Values>(initial);
  const audience = String(vals.audience || "one");
  const pick = ({
    event: { name: "eventId", label: "Event", options: events, placeholder: "Choose an event" },
    team: { name: "teamId", label: "Team", options: teams, placeholder: "Choose a team" },
    division: { name: "divisionId", label: "Division", options: divisions, placeholder: "Choose a division" },
    chapter: { name: "chapterId", label: "Chapter", options: chapters, placeholder: "Choose a chapter" },
  } as Record<string, { name: string; label: string; options: Opt[]; placeholder: string }>)[audience];
  const fields: FieldDef[] = [
    { name: "audience", label: "Send to", type: "select", options: audiences, placeholder: "Choose who gets it" },
    ...(audience === "one" ? [{ name: "to", label: "To", type: "accounts", placeholder: "Search by name, email or @username", help: "Add as many as you like. Each person gets their own copy." } as const] : []),
    ...(pick ? [{ ...pick, type: "select", required: true } as const] : []),
    ...(ACCOUNT_GROUPS.includes(audience) ? [
      { name: "branch", label: "Only this branch", type: "select", placeholder: "Any branch", options: BRANCHES.map((b) => ({ value: b, label: b })) } as const,
      { name: "year", label: "Only this year", type: "select", placeholder: "Any year", options: ACADEMIC_YEARS.map((y) => ({ value: y, label: y })) } as const,
    ] : []),
    { name: "subject", label: "Subject", required: true, max: 140 },
    { name: "body", label: "Message", type: "textarea", rows: 8, required: true, max: 8000, help: "Plain text. A blank line starts a new paragraph. It begins with “Hi <their name>,”." },
    ...(audience !== "one" ? [{ name: "confirm", label: "Yes, email this whole group now. This can’t be undone.", type: "checkbox" } as const] : []),
  ];

  // Who it goes to, asked from the server with the same rules the send uses.
  const who = JSON.stringify(Object.fromEntries(fields.filter((f) => !CONTENT.includes(f.name)).map((f) => [f.name, f.name === "audience" ? audience : f.name === "to" ? vals.to ?? [] : vals[f.name] || null])));
  const [count, setCount] = useState<number | null>(null);
  const [why, setWhy] = useState("");
  useEffect(() => {
    let live = true;
    if (who === JSON.stringify({ audience: "one", to: [] })) { setCount(null); setWhy(""); return; } // nobody picked yet: nothing to say
    const t = setTimeout(() => api<{ count: number }>("/api/admin/emails/count", { body: JSON.parse(who) }).then(
      (r) => { if (live) { setCount(r.count); setWhy(""); } },
      (e) => { if (live) { setCount(null); setWhy(e instanceof ApiError ? e.message : ""); } },
    ), 300);
    return () => { live = false; clearTimeout(t); };
  }, [who]);

  const [test, setTest] = useState("");
  async function sendTest() {
    setTest("Sending a test…");
    try {
      await api("/api/admin/emails/send", { body: { audience: "one", subject: vals.subject ?? "", body: vals.body ?? "", test: true } });
      setTest("Test sent to your own email.");
    } catch (e) {
      setTest(e instanceof ApiError ? `Test not sent: ${Object.values(e.fields ?? {})[0] ?? e.message}` : "Test not sent. Try again.");
    }
  }

  const people = count === null ? "" : `${count} ${count === 1 ? "person" : "people"}`;
  return (
    <AutoForm url="/api/admin/emails/send" submitLabel={count ? `Send to ${people}` : "Send email"} reset successMessage="Queued. It appears in the log below."
      {...(reused ? { redirect: "/admin/emails" } : { refresh: true, draft })}
      initial={initial} onValues={setVals} fields={fields}
      secondary={<>
        <button type="button" className="btn" onClick={sendTest} disabled={test === "Sending a test…"}>Send me a test</button>
        <span className="small muted" role="status">{count === null ? why : `Goes to ${people}.`}{test && <> {test}</>}</span>
      </>} />
  );
}
