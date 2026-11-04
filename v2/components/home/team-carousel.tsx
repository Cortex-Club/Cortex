"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowRight, ArrowUpRight, GithubLogo, LinkedinLogo, X as XIcon, XLogo } from "@phosphor-icons/react";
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

/**
 * Leadership, pinned while you scroll: the cards start as a clock-face circle around the section title, turn,
 * then open out into the coverflow row as the title rises above it. The caption follows the front card.
 */
export function TeamCarousel({ members }: { members: TeamShowcaseMember[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<TeamShowcaseMember | null>(null);
  const [front, setFront] = useState(0);
  const onSelectedChange = useCallback((i: number) => setFront(i), []);
  const track = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  // Same window the carousel uses to unfold (0.45 to 1), so title, caption and cards move together.
  const unfold = useTransform(scrollYProgress, [0.45, 1], [0, 1]);
  // The title fades out, moves above the row while hidden, then fades back in, so cards never slide across it.
  const lift = useTransform(scrollYProgress, [0.45, 0.75], [0, 1]);
  const titleOpacity = useTransform(scrollYProgress, [0.32, 0.45, 0.75, 0.9], [1, 0, 0, 1]);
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

  if (!ordered.length) {
    return (
      <div className="container">
        <div className="section-top"><h2 id="team-h">The people behind it</h2></div>
        <div className="empty">Team profiles will appear here when they are added.</div>
      </div>
    );
  }
  const m = ordered[front % ordered.length];
  return (
    <>
      <div ref={track} className="team-track">
        <motion.div className="team-stage" style={{ ["--m" as string]: still ? 1 : unfold, ["--t" as string]: still ? 1 : lift, ["--o" as string]: still ? 1 : titleOpacity }}>
          <div className="team-ring">
            <h2 id="team-h" className="team-title">The people behind it</h2>
            <CoverflowCarousel
              slides={slides}
              label="CORTEX leadership"
              introProgress={scrollYProgress}
              autoRotate={0.09}
              cardWidth="var(--team-card)"
              rotate={40}
              showNavigation
              onSelectedChange={onSelectedChange}
            />
          </div>
          <div className="team-foot">
            <div key={m.id} className="div-caption cf-caption">
              <p className="div-tagline">{m.title}</p>
              <h3>{m.name}</h3>
              {m.division && <p className="muted">{m.division}</p>}
              {isOpenSeat(m) ? <p className="muted small">Announcement coming soon.</p> : <button type="button" className="link" onClick={() => setOpen(m)}>Open profile <ArrowUpRight size={14} /></button>}
            </div>
            <Link href="/members" className="link team-dir">Member directory <ArrowRight size={14} /></Link>
          </div>
        </motion.div>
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
