"use client";

import { useRef, useState, type ComponentProps } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";
import { AutoForm } from "@/components/ui/auto-form";
import { ProfileCard } from "@/components/ui/profile-card";
import { initialsCard } from "@/components/home/team-carousel";

export type TeamPerson = {
  displayName: string; avatarUrl: string | null; bio: string | null; branch: string | null; academicYear: string | null;
  githubUrl: string | null; xUrl: string | null; linkedinUrl: string | null; interests: string[]; division: string | null;
};

const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/**
 * The team-entry form with the card it will make on the left (photo controls under it) and everything the card is
 * built from on the right, all updated as you type. Mirrors getTeam(): a linked card takes name, bio, links and
 * division from the profile; the card photo overrides the profile photo.
 */
export function TeamEntryForm({ people, divisions, fields, extra, ...form }: ComponentProps<typeof AutoForm> & { people: Record<string, TeamPerson>; divisions: Record<string, string> }) {
  const [v, setV] = useState<Record<string, unknown>>(form.initial ?? {});
  const [flipped, setFlipped] = useState(false);
  const [photo, setPhoto] = useState(typeof form.initial?.photoUrl === "string" ? form.initial.photoUrl : "");
  const [upload, setUpload] = useState<{ busy: boolean; err: string }>({ busy: false, err: "" });
  const file = useRef<HTMLInputElement>(null);
  const s = (k: string) => (typeof v[k] === "string" || typeof v[k] === "number" ? String(v[k]) : "");
  const slug = s("profileSlug");
  const p = people[slug];
  const name = p?.displayName ?? (s("name") || "Name");
  const title = s("title") || "Role / title";
  const division = p ? p.division : divisions[s("divisionId")] ?? null;
  const bio = p ? p.bio : s("bio") || null;
  const links = (p ? [["GitHub", p.githubUrl], ["LinkedIn", p.linkedinUrl], ["X", p.xUrl]] : [["GitHub", s("githubUrl")], ["LinkedIn", s("linkedinUrl")], ["X", s("xUrl")]]).filter(([, u]) => u) as [string, string][];
  const groupLabel = fields.find((f) => f.name === "group")?.options?.find((o) => o.value === s("group"))?.label;
  const face = photo || p?.avatarUrl || null;

  async function pick(f: File) {
    setUpload({ busy: true, err: "" });
    try {
      const body = new FormData();
      body.append("file", f);
      setPhoto((await api<{ url: string }>("/api/me/upload", { form: body })).url);
      setUpload({ busy: false, err: "" });
    } catch (e) {
      setUpload({ busy: false, err: e instanceof ApiError ? e.message : "Upload failed." });
    }
  }

  const card: [string, string | null | undefined][] = [
    ["Role", s("title") || null], ["Group", groupLabel], ["Team year", s("year") || null], ["Division", division],
    ["Display order", s("sortOrder") || null], ["On the website", v.visible === false ? "Hidden" : "Shown"],
  ];
  const profile: [string, string | null | undefined][] = p ? [["Studies", [p.branch, p.academicYear].filter(Boolean).join(", ") || null]] : [];

  return (
    <div className="team-entry">
      <div className="team-entry-top">
        <div className="team-entry-card">
          <div className="team-entry-preview" aria-label="Card preview">
            <ProfileCard flipped={flipped} onFlip={setFlipped} data={{
              name, title, handle: p ? slug : null, status: division ?? "Core team",
              avatarUrl: face || initialsCard(name), bio, interests: p?.interests ?? [],
              meta: [division, p?.branch, p?.academicYear].filter(Boolean).join(", ") || null,
              githubUrl: p ? p.githubUrl : s("githubUrl") || null, xUrl: p ? p.xUrl : s("xUrl") || null, linkedinUrl: p ? p.linkedinUrl : s("linkedinUrl") || null,
            }} />
          </div>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="file-picker-input" tabIndex={-1} aria-hidden="true"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void pick(f); }} />
          <div className="team-entry-photo" aria-invalid={!!upload.err} aria-describedby={upload.err ? "team-entry-photo-error" : undefined}>
            <button type="button" className="btn" disabled={upload.busy} onClick={() => file.current?.click()}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4m0 0L8 8m4-4 4 4" /><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" /></svg>
              {upload.busy ? "Uploading…" : photo ? "Change card photo" : "Choose card photo"}
            </button>
            {photo && <button type="button" className="btn" onClick={() => setPhoto("")}>{p ? "Use profile photo instead" : "Remove photo"}</button>}
          </div>
          <p id="team-entry-photo-error" className="help team-entry-note">{upload.err ? <span className="err" role="status">{upload.err}</span> : <>Tap the card to see its back.{p && !photo ? " Showing their profile photo." : ""}</>}</p>
        </div>

        <aside className="team-entry-who" aria-label="Card details">
          <header className="tew-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {face ? <img src={face} alt="" width={64} height={64} /> : <span className="tew-initials" aria-hidden="true">{initials(name)}</span>}
            <div>
              <span className={`tew-badge${p ? " on" : ""}`}>{p ? "Linked account" : "No account linked"}</span>
              <h3>{name}</h3>
              <span className="tew-sub">{p ? `@${slug}` : "Details typed in by hand"}{s("title") ? ` · ${s("title")}` : ""}</span>
            </div>
          </header>

          <section>
            <h4>On the card</h4>
            <dl className="tew-facts">{card.map(([k, val]) => <div key={k}><dt>{k}</dt><dd className={val ? "" : "is-empty"}>{val || "Not set"}</dd></div>)}</dl>
          </section>

          <section>
            <h4>{p ? "From their profile" : "About"}</h4>
            <dl className="tew-facts">
              {profile.map(([k, val]) => <div key={k}><dt>{k}</dt><dd className={val ? "" : "is-empty"}>{val || "Not set"}</dd></div>)}
              {p && <div><dt>Interests</dt><dd className={p.interests.length ? "" : "is-empty"}>{p.interests.length ? <span className="tew-chips">{p.interests.map((i) => <span key={i} className="chip">{i}</span>)}</span> : "Not set"}</dd></div>}
              <div className="wide"><dt>Bio</dt><dd className={bio ? "tew-bio" : "is-empty"}>{bio || "Not set"}</dd></div>
              <div className="wide"><dt>Links</dt><dd className={links.length ? "" : "is-empty"}>{links.length
                ? <span className="tew-links">{links.map(([label, url]) => <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="btn sm">{label} ↗</a>)}</span>
                : "None"}</dd></div>
            </dl>
          </section>

          <footer className="tew-foot">
            {p ? <>
              <Link href={`/members/${slug}`} target="_blank" className="btn primary sm">Visit profile ↗</Link>
              <span className="help">Name, bio, links and division come from this profile, so the card stays current when they update it.</span>
            </> : <span className="help">Pick the person in <b>Person</b> below to fill the card from their profile, or type the details by hand for faculty and alumni without an account.</span>}
          </footer>
        </aside>
      </div>
      <AutoForm {...form} fields={fields.filter((f) => f.name !== "photoUrl")} extra={{ ...extra, photoUrl: photo || null }}
        onValues={setV} onSaved={() => { if (form.reset) setPhoto(""); }} />
    </div>
  );
}
