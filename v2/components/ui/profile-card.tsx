"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowUUpLeft, ArrowUpRight, GithubLogo, LinkedinLogo, XLogo } from "@phosphor-icons/react";

/*
 * Profile card in the spirit of the holographic "ProfileCard" pattern, built for v2's tokens and Phosphor icons:
 * portrait front with name, role, handle and status; a pointer-following tilt and light sheen (fine pointers only,
 * off for reduced motion); click flips it to an About side with bio, interests and social links.
 */

export type ProfileCardData = {
  name: string;
  title: string;
  handle?: string | null;
  status?: string;
  avatarUrl: string;
  bio?: string | null;
  interests?: string[];
  meta?: string | null;
  githubUrl?: string | null;
  xUrl?: string | null;
  linkedinUrl?: string | null;
  profileHref?: string | null;
};

export function ProfileCard({ data, flipped, onFlip, tiltStrength = 10 }: {
  data: ProfileCardData;
  flipped: boolean;
  onFlip: (next: boolean) => void;
  tiltStrength?: number;
}) {
  const tilt = useRef<HTMLDivElement>(null);

  // Tilt and sheen are written straight to CSS variables; nothing re-renders while the pointer moves.
  const onMove = (e: React.PointerEvent) => {
    const el = tilt.current;
    if (!el || e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - py) * tiltStrength}deg`);
    el.style.setProperty("--ry", `${(px - 0.5) * tiltStrength}deg`);
    el.style.setProperty("--gx", `${px * 100}%`);
    el.style.setProperty("--gy", `${py * 100}%`);
    el.style.setProperty("--glare", "1");
  };
  const onLeave = () => {
    const el = tilt.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--glare", "0");
  };

  const socials = [
    data.githubUrl && { href: data.githubUrl, label: "GitHub", Icon: GithubLogo },
    data.xUrl && { href: data.xUrl, label: "X", Icon: XLogo },
    data.linkedinUrl && { href: data.linkedinUrl, label: "LinkedIn", Icon: LinkedinLogo },
  ].filter(Boolean) as { href: string; label: string; Icon: typeof GithubLogo }[];

  return (
    <div ref={tilt} className="pc" onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className={flipped ? "pc-flip is-flipped" : "pc-flip"}>
        <button type="button" className="pc-face pc-front" aria-label={`${data.name}, ${data.title}. Show about`} aria-hidden={flipped} tabIndex={flipped ? -1 : 0} onClick={() => onFlip(true)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={data.avatarUrl} alt="" draggable={false} loading="lazy" />
          <span className="pc-shade" aria-hidden="true" />
          <span className="pc-glare" aria-hidden="true" />
          {data.status && <span className="pc-status"><i aria-hidden="true" />{data.status}</span>}
          <span className="pc-info">
            <span className="pc-name">{data.name}</span>
            <span className="pc-title">{data.title}</span>
            <span className="pc-bar">
              <span className="pc-handle">{data.handle ? `@${data.handle}` : "CORTEX"}</span>
              <span className="pc-cta">About</span>
            </span>
          </span>
        </button>

        <div className="pc-face pc-back" aria-hidden={!flipped}>
          <div className="pc-back-top">
            <div>
              <p className="pc-title">{data.title}</p>
              <p className="pc-back-name">{data.name}</p>
              {data.meta && <p className="pc-meta">{data.meta}</p>}
            </div>
            <button type="button" className="icon-btn" aria-label="Flip back" tabIndex={flipped ? 0 : -1} onClick={() => onFlip(false)}><ArrowUUpLeft size={16} /></button>
          </div>
          <p className="pc-label">About</p>
          <p className="pc-bio">{data.bio || "Their profile story is on its way."}</p>
          {!!data.interests?.length && (
            <div className="pc-chips">{data.interests.slice(0, 4).map((t) => <span key={t} className="chip on">{t}</span>)}</div>
          )}
          <div className="pc-actions">
            {socials.map(({ href, label, Icon }) => (
              <a key={label} className="icon-btn" href={href} target="_blank" rel="noopener noreferrer nofollow" aria-label={label} tabIndex={flipped ? 0 : -1}><Icon size={16} /></a>
            ))}
            {data.profileHref && <Link className="btn sm primary" href={data.profileHref} tabIndex={flipped ? 0 : -1}>Full profile <ArrowUpRight size={14} /></Link>}
          </div>
        </div>
      </div>
    </div>
  );
}
