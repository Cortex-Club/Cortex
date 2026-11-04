"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, GithubLogo, LinkedinLogo, X as XIcon, XLogo } from "@phosphor-icons/react";
import { Avatar } from "@/components/ui/misc";
import type { TeamShowcaseMember } from "@/components/site/team-showcase";
import { CoverflowCarousel, type CoverflowSlide } from "../ui/coverflow-carousel";

function rank(title: string) {
  const t = title.toLowerCase();
  if (t.includes("junior vice president")) return 3;
  if (t.includes("junior president")) return 2;
  if (t.includes("vice president")) return 1;
  if (t.includes("president")) return 0;
  if (t.includes("faculty coordinator")) return 4;
  return 5;
}

// Portrait for members without a photo: initials on the brand's dark surface, as an SVG data URL.
function initialsCard(name: string) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const esc = initials.replace(/[<>&"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#141416"/><circle cx="330" cy="70" r="140" fill="#ef2b47" opacity=".14"/><text x="200" y="228" text-anchor="middle" font-family="system-ui,sans-serif" font-size="120" font-weight="600" letter-spacing="-6" fill="#eeede9">${esc}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
const isOpenSeat = (m: TeamShowcaseMember) => m.name.trim().toLowerCase() === "to be announced";
// The ring needs enough cards to read as a ring; a small team repeats around it.
const MIN_CARDS = 8;

/** Leadership as a slowly turning coverflow ring; the caption follows the front card and opens a profile sheet. */
export function TeamCarousel({ members }: { members: TeamShowcaseMember[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<TeamShowcaseMember | null>(null);
  const [front, setFront] = useState(0);
  const onSelectedChange = useCallback((i: number) => setFront(i), []);
  const ordered = useMemo(
    () => [...members].sort((a, b) => rank(a.title) - rank(b.title) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [members],
  );
  const slides = useMemo<CoverflowSlide[]>(() => {
    if (!ordered.length) return [];
    return Array.from({ length: Math.max(MIN_CARDS, ordered.length) }, (_, i) => {
      const m = ordered[i % ordered.length];
      // An open seat shows its role instead of a person: initials of the title, labelled with the title.
      const open = isOpenSeat(m);
      return { src: m.photoUrl || initialsCard(open ? m.title.replace(/[^\p{L}\s]/gu, "") : m.name), alt: open ? `${m.title}, to be announced` : `${m.name}, ${m.title}`, label: open ? m.title : m.name };
    });
  }, [ordered]);

  useEffect(() => { if (open && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [open]);

  if (!ordered.length) return <div className="empty">Team profiles will appear here when they are added.</div>;
  const m = ordered[front % ordered.length];
  return (
    <>
      <CoverflowCarousel
        slides={slides}
        label="CORTEX leadership"
        intro
        autoRotate={0.09}
        cardWidth="clamp(200px, 24vw, 320px)"
        rotate={40}
        showNavigation
        onSelectedChange={onSelectedChange}
      />
      <div key={m.id} className="div-caption cf-caption">
        <p className="div-tagline">{m.title}</p>
        <h3>{m.name}</h3>
        {m.division && <p className="muted">{m.division}</p>}
        {isOpenSeat(m) ? <p className="muted small">Announcement coming soon.</p> : <button type="button" className="link" onClick={() => setOpen(m)}>Open profile <ArrowUpRight size={14} /></button>}
      </div>
      <dialog ref={dialog} className="sheet" aria-labelledby="team-sheet-name" onClose={() => setOpen(null)} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        {open && (
          <article className="sheet-body">
            <button type="button" className="icon-btn sheet-close" aria-label="Close profile" onClick={() => dialog.current?.close()}><XIcon size={16} /></button>
            <div className="row" style={{ gap: 18, alignItems: "center" }}>
              <Avatar name={open.name} src={open.photoUrl} size="lg" />
              <div>
                <p className="label-mono" style={{ margin: 0 }}>{open.title}</p>
                <h2 id="team-sheet-name" style={{ margin: "4px 0 0", fontSize: "2rem" }}>{open.name}</h2>
                {(open.division || open.branch || open.academicYear) && <p className="small muted" style={{ margin: 0 }}>{[open.division, open.branch, open.academicYear].filter(Boolean).join(", ")}</p>}
              </div>
            </div>
            {open.bio && <p style={{ marginTop: 22 }}>{open.bio}</p>}
            {open.interests.length > 0 && <div className="chips" style={{ marginTop: 16 }}>{open.interests.map((t) => <span key={t} className="chip on">{t}</span>)}</div>}
            <div className="row" style={{ marginTop: 24 }}>
              {open.githubUrl && <a className="icon-btn" href={open.githubUrl} target="_blank" rel="noopener noreferrer nofollow" aria-label="GitHub"><GithubLogo size={17} /></a>}
              {open.xUrl && <a className="icon-btn" href={open.xUrl} target="_blank" rel="noopener noreferrer nofollow" aria-label="X"><XLogo size={17} /></a>}
              {open.linkedinUrl && <a className="icon-btn" href={open.linkedinUrl} target="_blank" rel="noopener noreferrer nofollow" aria-label="LinkedIn"><LinkedinLogo size={17} /></a>}
              {open.profileSlug && <Link className="btn sm primary" href={`/members/${open.profileSlug}`} onClick={() => dialog.current?.close()}>Full profile</Link>}
            </div>
          </article>
        )}
      </dialog>
    </>
  );
}
