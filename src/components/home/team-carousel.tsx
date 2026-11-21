"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "@phosphor-icons/react";
import type { TeamShowcaseMember } from "@/components/site/team-showcase";
import { titleRank } from "@/lib/leadership";
import { CoverflowCarousel, type CoverflowSlide } from "../ui/coverflow-carousel";
import { ProfileCard, type ProfileCardData } from "../ui/profile-card";

// Portrait for members without a photo: initials on a transparent 3:4 sheet, so the card backdrop and foil show
// through like a cut-out photo. Set high so the name panel never covers them. Returned as an SVG data URL.
function initialsCard(text: string) {
  const initials = text.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const esc = initials.replace(/[<>&"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><text x="150" y="190" text-anchor="middle" font-family="system-ui,sans-serif" font-size="110" font-weight="600" letter-spacing="-5" fill="#d81f3a">${esc}</text></svg>`;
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



const byRank = (members: TeamShowcaseMember[]) =>
  [...members].sort((a, b) => titleRank(a.title) - titleRank(b.title) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

/** The same flip cards as the homepage, laid out in a grid (the /team page). One card is turned over at a time. */
export function TeamGrid({ members }: { members: TeamShowcaseMember[] }) {
  const cards = useMemo(() => byRank(members).map(toCard), [members]);
  const [flipped, setFlipped] = useState<number | null>(null);
  return (
    <ul className="team-grid" role="list">
      {cards.map((c, i) => (
        <li key={`${c.name}-${c.title}-${i}`}>
          <ProfileCard data={c} flipped={flipped === i} onFlip={(next) => setFlipped(next ? i : null)} />
        </li>
      ))}
    </ul>
  );
}

// Phones get the plain row: the pinned wheel intro repaints every card on every scroll frame, which lags there.
const PHONE = "(max-width: 767px)";
const subscribe = (cb: () => void) => { const m = matchMedia(PHONE); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
const usePhone = () => useSyncExternalStore(subscribe, () => matchMedia(PHONE).matches, () => false);

/**
 * Leadership, pinned while you scroll (not on phones): profile cards ride the upper half of a wheel under the title for half a
 * turn, then open out into the coverflow row. Clicking the front card flips it to its About side.
 * The wheel plays once per page load: progress only ever moves forward, so scrolling back up leaves the row open.
 * A refresh starts it again.
 */
export function TeamCarousel({ members, year }: { members: TeamShowcaseMember[]; year: number }) {
  const [front, setFront] = useState(0);
  const [flipped, setFlipped] = useState<number | null>(null);
  const onSelectedChange = useCallback((i: number) => setFront(i), []);
  // A flipped card closes when another card comes to the front.
  useEffect(() => setFlipped(null), [front]);
  const track = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  const still = useReducedMotion() || phone;
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  // The furthest the wheel has got: it follows the scroll forwards and never back.
  const progress = useMotionValue(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    if (v <= progress.get()) return;
    progress.set(v);
    if (v >= 0.999) collapse();
  });
  // Once the row is open, the 340dvh scroll runway has nothing left to drive: scrolling through it (either way) only
  // felt stuck. Shrink the section to one screen and move the scroll position up by the same amount, so nothing
  // on screen jumps.
  const collapse = () => {
    const el = track.current;
    if (!el || el.dataset.done !== undefined) return;
    const before = el.offsetHeight;
    el.dataset.done = "";
    const delta = before - el.offsetHeight;
    if (delta <= 0) return;
    const lenis = (window as unknown as { __lenis?: { scroll: number; scrollTo: (y: number, o: object) => void } }).__lenis;
    if (lenis) lenis.scrollTo(lenis.scroll - delta, { immediate: true, force: true });
    else window.scrollBy(0, -delta);
    import("../motion/gsap").then(({ ScrollTrigger }) => ScrollTrigger.refresh());
  };
  // Same window the carousel uses to unfold (0.6 to 1), so the footer and cards move together.
  const unfold = useTransform(progress, [0.6, 1], [0, 1]);
  const ordered = useMemo(() => byRank(members), [members]);
  const cards = useMemo(() => ordered.map(toCard), [ordered]);
  const slides = useMemo<CoverflowSlide[]>(() => {
    return cards.map((c) => ({ src: c.avatarUrl, alt: `${c.name}, ${c.title}` }));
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
          <div className="team-head">
            <p className="team-kicker"><span className="hero-dot" aria-hidden="true" />Team {year} · {ordered.length} roles</p>
            <h2 id="team-h" className="team-title">
              <span className="team-title-a">The people</span>
              <span className="team-title-b">behind <em>it.</em></span>
            </h2>
          </div>
          <CoverflowCarousel
            slides={slides}
            label="CORTEX leadership"
            introProgress={still ? undefined : progress}
            autoRotate={0.09}
            paused={flipped !== null}
            cardWidth="var(--team-card)"
            cardAspect={4 / 3}
            rotate={40}
            showNavigation
            onSelectedChange={onSelectedChange}
            renderSlide={(_, i) => (
              <ProfileCard data={cards[i]} flipped={flipped === i} onFlip={(next) => setFlipped(next ? i : null)} />
            )}
          />
        </div>
        <div className="team-foot">
          <p className="muted small">Tap the front card to see more.</p>
          <div className="row" style={{ gap: 20 }}>
            <Link href="/team" className="link team-dir">Every year's team <ArrowRight size={14} /></Link>
            <Link href="/members" className="link team-dir">Member directory <ArrowRight size={14} /></Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
