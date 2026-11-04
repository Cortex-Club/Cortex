"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, GithubLogo, LinkedinLogo, X as XIcon, XLogo } from "@phosphor-icons/react";
import { Avatar } from "@/components/ui/misc";
import type { TeamShowcaseMember } from "@/components/site/team-showcase";

function rank(title: string) {
  const t = title.toLowerCase();
  if (t.includes("junior vice president")) return 3;
  if (t.includes("junior president")) return 2;
  if (t.includes("vice president")) return 1;
  if (t.includes("president")) return 0;
  if (t.includes("faculty coordinator")) return 4;
  return 5;
}

/** Leadership as an editorial index: the president leads large, the rest follow; each opens a profile sheet. */
export function TeamGrid({ members }: { members: TeamShowcaseMember[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<TeamShowcaseMember | null>(null);
  const ordered = [...members].sort((a, b) => rank(a.title) - rank(b.title) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  useEffect(() => { if (open && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [open]);

  if (!ordered.length) return <div className="empty">Team profiles will appear here when they are added.</div>;
  return (
    <>
      <ul className="team-grid">
        {ordered.map((m, i) => (
          <li key={m.id} className={i === 0 ? "team-card is-lead" : "team-card"}>
            <button type="button" onClick={() => setOpen(m)} aria-label={`Open ${m.name}, ${m.title}`}>
              <span className="team-portrait"><Avatar name={m.name} src={m.photoUrl} size="lg" /></span>
              <span className="team-text">
                <span className="team-name">{m.name}</span>
                <span className="team-role">{m.title}</span>
                {m.division && <span className="team-div">{m.division}</span>}
              </span>
              <ArrowUpRight className="team-arrow" size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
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
