"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type TouchEvent } from "react";
import { PROFILE_INTERESTS } from "@/lib/constants";
import { Avatar, Empty } from "@/components/ui/misc";

export type TeamShowcaseMember = {
  id: string;
  name: string;
  title: string;
  sortOrder: number;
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

function titleRank(title: string) {
  const role = title.toLocaleLowerCase();
  if (role.includes("president") && !role.includes("vice")) return 0;
  if (role.includes("vice president")) return 1;
  if (role.includes("faculty coordinator")) return 2;
  return 3;
}

function InterestLink({ interest }: { interest: string }) {
  const known = PROFILE_INTERESTS.includes(interest as (typeof PROFILE_INTERESTS)[number]);
  return known
    ? <Link className="chip on" href={`/members?scope=all&interest=${encodeURIComponent(interest)}`}>{interest}</Link>
    : <span className="chip on">{interest}</span>;
}

export function TeamShowcase({ members }: { members: TeamShowcaseMember[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<number | null>(null);
  const lastWheelChange = useRef(0);
  const [featuredId, setFeaturedId] = useState(() => [...members].sort((a, b) => titleRank(a.title) - titleRank(b.title) || a.sortOrder - b.sortOrder)[0]?.id ?? "");
  const [activeMember, setActiveMember] = useState<TeamShowcaseMember | null>(null);
  const [viewportWidth, setViewportWidth] = useState(1200);

  const orderedMembers = useMemo(
    () => [...members].sort((a, b) => titleRank(a.title) - titleRank(b.title) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [members],
  );
  const featuredMember = orderedMembers.find((member) => member.id === featuredId)
    ?? orderedMembers.find((member) => titleRank(member.title) === 0)
    ?? orderedMembers[0];

  useEffect(() => {
    const updateWidth = () => setViewportWidth(window.innerWidth);
    updateWidth();
    window.addEventListener("resize", updateWidth, { passive: true });
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  useEffect(() => {
    const node = dialog.current;
    if (activeMember && node && !node.open) node.showModal();
  }, [activeMember]);

  const slots = useMemo(() => {
    const result = new Map<string, number>();
    if (!featuredMember) return result;
    result.set(featuredMember.id, 0);
    const surrounding = orderedMembers.filter((member) => member.id !== featuredMember.id);
    surrounding.forEach((member, index) => {
      const distance = Math.floor(index / 2) + 1;
      result.set(member.id, index % 2 === 0 ? -distance : distance);
    });
    return result;
  }, [featuredMember, orderedMembers]);

  function moveFeatured(direction: -1 | 1) {
    if (orderedMembers.length < 2 || !featuredMember) return;
    const current = orderedMembers.findIndex((member) => member.id === featuredMember.id);
    const next = (current + direction + orderedMembers.length) % orderedMembers.length;
    setFeaturedId(orderedMembers[next].id);
  }

  function offsetFor(slot: number) {
    if (slot === 0) return 0;
    const mobile = viewportWidth <= 700;
    const step = mobile ? Math.min(166, viewportWidth * 0.43) : viewportWidth <= 980 ? 246 : 310;
    const distance = Math.abs(slot);
    const offset = step + (distance - 1) * (mobile ? 142 : 208);
    return Math.sign(slot) * offset;
  }

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStart.current = event.touches[0]?.clientX ?? null;
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    const end = event.changedTouches[0]?.clientX;
    touchStart.current = null;
    if (start == null || end == null || Math.abs(end - start) < 52) return;
    moveFeatured(end < start ? 1 : -1);
  }

  if (members.length === 0) return <Empty>Team profiles will appear here when they are added.</Empty>;

  return (
    <>
      <div className="team-gallery-toolbar" data-reveal>
        <p className="small muted">The President leads the gallery. Choose a profile to bring it forward, then open its details.</p>
        <div className="team-gallery-controls" aria-label="Leadership gallery controls">
          <button type="button" className="team-gallery-arrow" aria-label="Feature previous team member" onClick={() => moveFeatured(-1)}><span aria-hidden="true">←</span></button>
          <button type="button" className="team-gallery-arrow" aria-label="Feature next team member" onClick={() => moveFeatured(1)}><span aria-hidden="true">→</span></button>
        </div>
      </div>
      <div
        className="team-gallery"
        tabIndex={0}
        role="region"
        aria-label="CORTEX leadership profile gallery"
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") { event.preventDefault(); moveFeatured(-1); }
          if (event.key === "ArrowRight") { event.preventDefault(); moveFeatured(1); }
        }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onWheel={(event) => {
          const horizontalDelta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.shiftKey ? event.deltaY : 0;
          if (Math.abs(horizontalDelta) < 24) return;
          event.preventDefault();
          const now = performance.now();
          if (now - lastWheelChange.current < 420) return;
          lastWheelChange.current = now;
          moveFeatured(horizontalDelta > 0 ? 1 : -1);
        }}
      >
        <div className="team-gallery-arc" aria-hidden="true" />
        {orderedMembers.map((member, index) => {
          const slot = slots.get(member.id) ?? 0;
          const distance = Math.abs(slot);
          const featured = member.id === featuredMember?.id;
          const style = {
            "--gallery-x": `${offsetFor(slot)}px`,
            "--gallery-y": `${distance * (viewportWidth <= 700 ? 18 : 30)}px`,
            "--gallery-scale": featured ? 1 : Math.max(viewportWidth <= 700 ? 0.76 : 0.78, 1 - distance * 0.11),
            "--gallery-rotation": `${slot * (viewportWidth <= 700 ? -3.2 : -4.5)}deg`,
            "--gallery-opacity": featured ? 1 : Math.max(0.48, 1 - distance * 0.18),
            "--gallery-depth": orderedMembers.length - distance,
            "--gallery-order": index,
          } as CSSProperties;
          return (
            <article
              key={member.id}
              className="team-gallery-card"
              data-slot={slot}
              data-featured={featured}
              style={style}
              aria-current={featured ? "true" : undefined}
            >
              <button
                type="button"
                className="team-gallery-select"
                aria-pressed={featured}
                aria-label={featured ? `${member.name}, ${member.title}, featured` : `Bring ${member.name}, ${member.title}, to the centre`}
                onClick={() => setFeaturedId(member.id)}
              >
                <span className="team-card-portrait"><Avatar name={member.name} src={member.photoUrl} size="lg" /></span>
                <span className="team-card-body">
                  <span className="team-card-index">CORTEX / {String(index + 1).padStart(2, "0")}</span>
                  <span className="team-card-name">{member.name}</span>
                  <span className="team-card-role">{member.title}</span>
                  {member.division && <span className="team-card-division">{member.division}</span>}
                  {member.bio && <span className="team-card-bio">{member.bio}</span>}
                  {member.interests.length > 0 && <span className="chips team-card-interests" aria-label="Shared interests">{member.interests.slice(0, 3).map((interest) => <span key={interest} className="chip on">{interest}</span>)}{member.interests.length > 3 && <span className="chip">+{member.interests.length - 3}</span>}</span>}
                  <span className="team-card-open">{featured ? "Featured profile" : "Bring to centre"}<span aria-hidden="true">{featured ? "●" : "↗"}</span></span>
                </span>
              </button>
              <button type="button" className="team-card-details" onClick={() => setActiveMember(member)} aria-label={`Open ${member.name}'s profile details`}>
                <span aria-hidden="true">↗</span><span>Profile details</span>
              </button>
            </article>
          );
        })}
      </div>
      <p className="team-gallery-caption" aria-live="polite">Featured: <strong>{featuredMember?.name}</strong><span>{featuredMember?.title}</span></p>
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
