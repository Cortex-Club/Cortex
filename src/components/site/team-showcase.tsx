"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { PROFILE_INTERESTS } from "@/lib/constants";
import { Avatar, Empty } from "@/components/ui/misc";

export type TeamShowcaseMember = {
  id: string;
  name: string;
  title: string;
  bio: string | null;
  photoUrl: string | null;
  githubUrl: string | null;
  xUrl: string | null;
  linkedinUrl: string | null;
  profileSlug: string | null;
  interests: string[];
  division: string | null;
  branch: string | null;
  academicYear: string | null;
};

function InterestLink({ interest }: { interest: string }) {
  const known = PROFILE_INTERESTS.includes(interest as (typeof PROFILE_INTERESTS)[number]);
  return known
    ? <Link className="chip on" href={`/members?scope=all&interest=${encodeURIComponent(interest)}`}>{interest}</Link>
    : <span className="chip on">{interest}</span>;
}

export function TeamShowcase({ members }: { members: TeamShowcaseMember[] }) {
  const track = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [activeMember, setActiveMember] = useState<TeamShowcaseMember | null>(null);

  useEffect(() => {
    const node = track.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const max = node.scrollWidth - node.clientWidth;
      const canMove = event.deltaY > 0 ? node.scrollLeft < max - 1 : node.scrollLeft > 1;
      if (!canMove) return;
      event.preventDefault();
      node.scrollBy({ left: event.deltaY, behavior: "auto" });
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const node = dialog.current;
    if (activeMember && node && !node.open) node.showModal();
  }, [activeMember]);

  function moveGallery(direction: -1 | 1) {
    const node = track.current;
    if (!node) return;
    const card = node.querySelector<HTMLElement>(".team-gallery-card");
    const distance = card ? card.getBoundingClientRect().width + 18 : node.clientWidth * 0.8;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollBy({ left: direction * distance, behavior: reduceMotion ? "auto" : "smooth" });
  }

  if (members.length === 0) return <Empty>Team profiles will appear here when they are added.</Empty>;

  return (
    <>
      <div className="team-gallery-toolbar">
        <p className="small muted">Select a profile to see the information they have shared.</p>
        <div className="team-gallery-controls">
          <button type="button" className="team-gallery-arrow" aria-label="Scroll team gallery left" onClick={() => moveGallery(-1)}><span aria-hidden="true">←</span></button>
          <button type="button" className="team-gallery-arrow" aria-label="Scroll team gallery right" onClick={() => moveGallery(1)}><span aria-hidden="true">→</span></button>
        </div>
      </div>
      <div className="team-gallery" ref={track} tabIndex={0} role="region" aria-label="CORTEX team profiles" onKeyDown={(event) => {
        if (event.key === "ArrowLeft") { event.preventDefault(); moveGallery(-1); }
        if (event.key === "ArrowRight") { event.preventDefault(); moveGallery(1); }
      }}>
        {members.map((member, index) => (
          <button
            key={member.id}
            type="button"
            className="team-gallery-card"
            data-reveal="team-card"
            style={{ "--team-card-index": index } as CSSProperties}
            aria-label={`View ${member.name}, ${member.title}`}
            onClick={() => setActiveMember(member)}
          >
            <span className="team-card-portrait"><Avatar name={member.name} src={member.photoUrl} size="lg" /></span>
            <span className="team-card-body">
              <span className="team-card-index">CORTEX / {String(index + 1).padStart(2, "0")}</span>
              <span className="team-card-name">{member.name}</span>
              <span className="team-card-role">{member.title}</span>
              {member.division && <span className="team-card-division">{member.division}</span>}
              {member.bio && <span className="team-card-bio">{member.bio}</span>}
              {member.interests.length > 0 && <span className="chips team-card-interests" aria-label="Interests">{member.interests.slice(0, 3).map((interest) => <span key={interest} className="chip on">{interest}</span>)}{member.interests.length > 3 && <span className="chip">+{member.interests.length - 3}</span>}</span>}
              <span className="team-card-open">View profile <span aria-hidden="true">↗</span></span>
            </span>
          </button>
        ))}
      </div>
      <dialog className="team-profile-dialog" ref={dialog} aria-labelledby="team-profile-name" onClose={() => setActiveMember(null)} onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}>
        {activeMember && (
          <article className="team-profile-detail">
            <button type="button" className="team-profile-close" aria-label="Close profile" onClick={() => dialog.current?.close()}>×</button>
            <div className="team-profile-heading">
              <Avatar name={activeMember.name} src={activeMember.photoUrl} size="lg" />
              <div>
                <span className="eyebrow">{activeMember.title}</span>
                <h2 id="team-profile-name">{activeMember.name}</h2>
                {(activeMember.division || activeMember.branch || activeMember.academicYear) && <p className="small muted">{[activeMember.division, activeMember.branch, activeMember.academicYear].filter(Boolean).join(" · ")}</p>}
              </div>
            </div>
            {activeMember.bio && <section><h3>About</h3><p className="team-profile-bio">{activeMember.bio}</p></section>}
            {activeMember.interests.length > 0 && <section><h3>Interests</h3><div className="chips">{activeMember.interests.map((interest) => <InterestLink key={interest} interest={interest} />)}</div></section>}
            {(activeMember.githubUrl || activeMember.xUrl || activeMember.linkedinUrl) && <nav className="row team-profile-links" aria-label={`${activeMember.name} links`}>
              {activeMember.githubUrl && <a href={activeMember.githubUrl} target="_blank" rel="noopener noreferrer nofollow" className="link">GitHub ↗</a>}
              {activeMember.xUrl && <a href={activeMember.xUrl} target="_blank" rel="noopener noreferrer nofollow" className="link">X ↗</a>}
              {activeMember.linkedinUrl && <a href={activeMember.linkedinUrl} target="_blank" rel="noopener noreferrer nofollow" className="link">LinkedIn ↗</a>}
            </nav>}
            {activeMember.profileSlug && <Link className="btn primary sm" href={`/members/${activeMember.profileSlug}`} onClick={() => dialog.current?.close()}>Open full profile</Link>}
          </article>
        )}
      </dialog>
    </>
  );
}
