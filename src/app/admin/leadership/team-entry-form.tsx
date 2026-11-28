"use client";

import { useState, type ComponentProps } from "react";
import { AutoForm } from "@/components/ui/auto-form";
import { ProfileCard } from "@/components/ui/profile-card";
import { initialsCard } from "@/components/home/team-carousel";

export type TeamPerson = {
  displayName: string; avatarUrl: string | null; bio: string | null; branch: string | null; academicYear: string | null;
  githubUrl: string | null; xUrl: string | null; linkedinUrl: string | null; interests: string[]; division: string | null;
};

/**
 * The team-entry form with the card it will make drawn above it, updated as you type. Mirrors getTeam(): a linked
 * card takes name, bio, links and division from the profile; the card photo overrides the profile photo.
 */
export function TeamEntryForm({ people, divisions, ...form }: ComponentProps<typeof AutoForm> & { people: Record<string, TeamPerson>; divisions: Record<string, string> }) {
  const [v, setV] = useState<Record<string, unknown>>(form.initial ?? {});
  const [flipped, setFlipped] = useState(false);
  const s = (k: string) => (typeof v[k] === "string" ? (v[k] as string) : "");
  const p = people[s("profileSlug")];
  const name = p?.displayName ?? (s("name") || "Name");
  const title = s("title") || "Role / title";
  const division = p ? p.division : divisions[s("divisionId")] ?? null;
  return (
    <div className="team-entry">
      <div className="team-entry-preview" aria-label="Card preview">
        <ProfileCard flipped={flipped} onFlip={setFlipped} data={{
          name, title, handle: p ? s("profileSlug") : null, status: division ?? "Core team",
          avatarUrl: s("photoUrl") || p?.avatarUrl || initialsCard(name),
          bio: p ? p.bio : s("bio") || null, interests: p?.interests ?? [],
          meta: [division, p?.branch, p?.academicYear].filter(Boolean).join(", ") || null,
          githubUrl: p ? p.githubUrl : s("githubUrl") || null, xUrl: p ? p.xUrl : s("xUrl") || null, linkedinUrl: p ? p.linkedinUrl : s("linkedinUrl") || null,
        }} />
        <p className="help">Preview. Tap the card to see its back.{v.visible === false ? " Hidden: not shown on the website." : ""}</p>
      </div>
      <AutoForm {...form} onValues={setV} />
    </div>
  );
}
