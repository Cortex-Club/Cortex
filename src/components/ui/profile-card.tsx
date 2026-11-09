"use client";

import Link from "next/link";
import { ArrowUUpLeft, ArrowUpRight, GithubLogo, LinkedinLogo, XLogo } from "@phosphor-icons/react";
import ReactBitsProfileCard from "./react-bits-profile-card";
import { useSiteTheme } from "../site/use-site-theme";

/*
 * Flip card: the React Bits ProfileCard is the front; clicking it (or its button) turns the card over to an About
 * side with bio, interests and social links. Clicking the About side anywhere outside a link turns it back.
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

export function ProfileCard({ data, flipped, onFlip }: {
  data: ProfileCardData;
  flipped: boolean;
  onFlip: (next: boolean) => void;
}) {
  const theme = useSiteTheme();
  const socials = [
    data.githubUrl && { href: data.githubUrl, label: "GitHub", Icon: GithubLogo },
    data.xUrl && { href: data.xUrl, label: "X", Icon: XLogo },
    data.linkedinUrl && { href: data.linkedinUrl, label: "LinkedIn", Icon: LinkedinLogo },
  ].filter(Boolean) as { href: string; label: string; Icon: typeof GithubLogo }[];

  return (
    <div className="pc">
      <div className={flipped ? "pc-flip is-flipped" : "pc-flip"}>
        <div className="pc-face" aria-hidden={flipped} inert={flipped}>
          <ReactBitsProfileCard
            name={data.name}
            title={data.title}
            avatarUrl={data.avatarUrl}
            iconUrl="/cortex-pattern.svg"
            showUserInfo={false}
            theme={theme}
            onCardClick={() => onFlip(true)}
          />
        </div>

        <div
          className="pc-face pc-back"
          aria-hidden={!flipped}
          inert={!flipped}
          onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) onFlip(false); }}
        >
          <div className="pc-back-top">
            <div>
              <p className="pc-title">{data.title}</p>
              <p className="pc-back-name">{data.name}</p>
              {data.meta && <p className="pc-meta">{data.meta}</p>}
            </div>
            <button type="button" className="icon-btn" aria-label="Flip back"><ArrowUUpLeft size={16} /></button>
          </div>
          <p className="pc-label">About</p>
          <p className="pc-bio">{data.bio || "Their profile story is on its way."}</p>
          {!!data.interests?.length && (
            <div className="pc-chips">{data.interests.slice(0, 4).map((t) => <span key={t} className="chip on">{t}</span>)}</div>
          )}
          <div className="pc-actions">
            {socials.map(({ href, label, Icon }) => (
              <a key={label} className="icon-btn" href={href} target="_blank" rel="noopener noreferrer nofollow" aria-label={label}><Icon size={16} /></a>
            ))}
            {data.profileHref
              ? <Link className="btn sm primary" href={data.profileHref}>Visit profile <ArrowUpRight size={14} /></Link>
              : <span className="pc-meta">No public profile yet</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
