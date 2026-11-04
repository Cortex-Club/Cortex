"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "@phosphor-icons/react";
import type { TeamShowcaseMember } from "@/components/site/team-showcase";
import { CoverflowCarousel, type CoverflowSlide } from "../ui/coverflow-carousel";
import { ProfileCard, type ProfileCardData } from "../ui/profile-card";

function rank(title: string) {
  const t = title.toLowerCase();
  if (t.includes("junior vice president")) return 3;
  if (t.includes("junior president")) return 2;
  if (t.includes("vice president")) return 1;
  if (t.includes("president")) return 0;
  if (t.includes("faculty coordinator")) return 4;
  return 5;
}

// Portrait for members without a photo: initials on the brand's dark surface (3:4, set high so the name panel
// below never covers them), as an SVG data URL.
function initialsCard(text: string) {
  const initials = text.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const esc = initials.replace(/[<>&"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><rect width="300" height="400" fill="#141416"/><circle cx="250" cy="60" r="130" fill="#ef2b47" opacity=".16"/><text x="150" y="190" text-anchor="middle" font-family="system-ui,sans-serif" font-size="110" font-weight="600" letter-spacing="-5" fill="#eeede9">${esc}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
const isOpenSeat = (m: TeamShowcaseMember) => m.name.trim().toLowerCase() === "to be announced";

function toCard(m: TeamShowcaseMember): ProfileCardData {
  const open = isOpenSeat(m);
  return {
    name: m.name,
    title: m.title,
    handle: m.profileSlug,
    status: open ? "Seat open" : m.division ?? "Core team",
    avatarUrl: m.photoUrl || initialsCard(open ? m.title.replace(/[^\p{L}\s]/gu, "") : m.name),
    bio: open ? "This role hasn't been announced yet. Check back soon." : m.bio,
    interests: m.interests,
    meta: [m.division, m.branch, m.academicYear].filter(Boolean).join(", ") || null,
    githubUrl: m.githubUrl,
    xUrl: m.xUrl,
    linkedinUrl: m.linkedinUrl,
    profileHref: m.profileSlug ? `/members/${m.profileSlug}` : null,
  };
}

// The wheel needs enough cards to read as a wheel; a small team repeats around it.
const MIN_CARDS = 16;

// Dev-only test card (photo, bio, socials) so the card design can be checked before real profiles exist.
// Never rendered in production builds. Delete once real members have photos.
const SAMPLE: TeamShowcaseMember = {
  id: "sample", name: "Aarav Mehta", title: "President", sortOrder: -1,
  bio: "Sample profile for testing. Leads CORTEX, works on applied ML and keeps the projects shipping.",
  photoUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=600&q=80",
  githubUrl: "https://github.com", xUrl: "https://x.com", linkedinUrl: "https://linkedin.com",
  profileSlug: null, interests: ["Machine learning", "Robotics", "Open source"],
  division: "Core team", branch: "CSE", academicYear: "3rd year",
};

/**
 * Leadership, pinned while you scroll: profile cards ride the upper half of a wheel under the title for half a
 * turn, then open out into the coverflow row. Clicking the front card flips it to its About side.
 */
export function TeamCarousel({ members }: { members: TeamShowcaseMember[] }) {
  const [front, setFront] = useState(0);
  const [flipped, setFlipped] = useState<number | null>(null);
  const onSelectedChange = useCallback((i: number) => setFront(i), []);
  // A flipped card closes when another card comes to the front.
  useEffect(() => setFlipped(null), [front]);
  const track = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  // Same window the carousel uses to unfold (0.6 to 1), so the footer and cards move together.
  const unfold = useTransform(scrollYProgress, [0.6, 1], [0, 1]);
  const ordered = useMemo(
    () => [...(process.env.NODE_ENV === "development" ? [SAMPLE, ...members] : members)].sort((a, b) => rank(a.title) - rank(b.title) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [members],
  );
  const cards = useMemo(() => ordered.map(toCard), [ordered]);
  const slides = useMemo<CoverflowSlide[]>(() => {
    if (!cards.length) return [];
    return Array.from({ length: Math.max(MIN_CARDS, cards.length) }, (_, i) => {
      const c = cards[i % cards.length];
      return { src: c.avatarUrl, alt: `${c.name}, ${c.title}` };
    });
  }, [cards]);

  if (!ordered.length) {
    return (
      <div className="container">
        <div className="section-top"><h2 id="team-h">The people behind it</h2></div>
        <div className="empty">Team profiles will appear here when they are added.</div>
      </div>
    );
  }
  return (
    <div ref={track} className="team-track">
      <motion.div className="team-stage" style={{ ["--m" as string]: still ? 1 : unfold }}>
        <div className="team-ring">
          <h2 id="team-h" className="team-title">The people behind it</h2>
          <CoverflowCarousel
            slides={slides}
            label="CORTEX leadership"
            introProgress={scrollYProgress}
            autoRotate={0.09}
            paused={flipped !== null}
            cardWidth="var(--team-card)"
            cardAspect={4 / 3}
            rotate={40}
            showNavigation
            onSelectedChange={onSelectedChange}
            renderSlide={(_, i) => (
              <ProfileCard data={cards[i % cards.length]} flipped={flipped === i} onFlip={(next) => setFlipped(next ? i : null)} />
            )}
          />
        </div>
        <div className="team-foot">
          <p className="muted small">Tap the front card to see more.</p>
          <Link href="/members" className="link team-dir">Member directory <ArrowRight size={14} /></Link>
        </div>
      </motion.div>
    </div>
  );
}
