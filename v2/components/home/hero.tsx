"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarBlank } from "@phosphor-icons/react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";
import { LOADER_DONE } from "../site/loader";
import GradientASCII from "../ui/gradient-ascii";

type NextEvent = { title: string; slug: string; startsAt: string } | null;

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

// The brand red, from the shadow's edge to the hottest point of the glow.
const DARK = ["#3a0710", "#a50e26", "#ef2b47", "#ff8a98", "#ffe6ea"];
const LIGHT = ["#f6c9cf", "#ef2b47", "#c8102e", "#6e0a19"];

/** Follows the site theme (data-theme on <html>) and resolves the mono font's real family name for the canvas. */
function useCanvasTheme() {
  const [state, setState] = useState({ light: false, font: "ui-monospace, monospace" });
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setState({
      light: root.dataset.theme === "light",
      font: getComputedStyle(root).getPropertyValue("--font-mono").trim() || "ui-monospace, monospace",
    });
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return state;
}

/**
 * Home hero: ASCII light rising from the bottom (React Bits GradientASCII), the headline centred in the dark
 * above it, and real numbers sitting in the glow. Waits for the opening sequence, then the headline rises line by
 * line; scrolling away lifts the copy and dims the light, handing off to the tagline.
 */
export function Hero({ kicker, title, highlight, intro, cta, members, divisions, nextEvent }: {
  kicker: string; title: string; highlight: string; intro: string; cta: string;
  members: number; divisions: number; nextEvent: NextEvent;
}) {
  const root = useRef<HTMLElement>(null);
  const { light, font } = useCanvasTheme();

  useGSAP(() => {
    const q = gsap.utils.selector(root);
    if (reducedMotion()) return;
    const intro = gsap.timeline({ paused: true, defaults: { ease: "expo.out" } })
      .from(q(".hero-line > span"), { yPercent: 110, duration: 1.3, stagger: 0.09 })
      .from(q(".hero-kicker, .hero-sub, .hero-actions, .hero-stats"), { y: 24, opacity: 0, duration: 1, stagger: 0.08 }, 0.3);
    const play = () => intro.play();
    if (document.documentElement.dataset.loader === "1") window.addEventListener(LOADER_DONE, play, { once: true });
    else play();

    gsap.timeline({ scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: 0.5 } })
      .to(q(".hero-field"), { yPercent: 18, opacity: 0.3, ease: "none" }, 0)
      .to(q(".hero-copy, .hero-stats"), { yPercent: -30, opacity: 0, ease: "none" }, 0);
    return () => window.removeEventListener(LOADER_DONE, play);
  }, { scope: root });

  return (
    <section ref={root} className="hero" data-scene="hero" aria-labelledby="hero-title">
      <div className="hero-field">
        <GradientASCII
          shape="rise"
          colors={light ? LIGHT : DARK}
          lightMode={light}
          fontFamily={font}
          characters=" .:-=+*x#%@"
          cellSize={16}
          density={0.85}
          scale={1.6}
          glow={0.5}
          flow={0.6}
          speed={0.8}
          gradientOpacity={0.9}
          grain={0.06}
          clickEffect="wave"
        />
      </div>

      <div className="container hero-inner">
        <div className="hero-copy">
          <p className="hero-kicker"><span className="hero-dot" aria-hidden="true" />{kicker}</p>
          <h1 id="hero-title" className="hero-title" aria-label={`${title} ${highlight}`}>
            <span className="hero-line" aria-hidden="true"><span>{title}</span></span>
            <span className="hero-line" aria-hidden="true"><span className="accent">{highlight}</span></span>
          </h1>
          <p className="hero-sub">{intro}</p>
          <div className="hero-actions">
            <Link href="/#about" className="hero-cta">
              {cta}
              <span className="hero-cta-icon" aria-hidden="true"><ArrowDownRight size={18} weight="bold" /></span>
            </Link>
            <Link href="/events" className="hero-ghost"><CalendarBlank size={18} aria-hidden="true" />Upcoming events</Link>
          </div>
        </div>

        <dl className="hero-stats">
          <div><dt>Members</dt><dd>{members}</dd></div>
          <div><dt>Divisions</dt><dd>{divisions}</dd></div>
          <div className="hero-next">
            <dt>Next event</dt>
            <dd>
              {nextEvent ? (
                <Link href={`/events/${nextEvent.slug}`} className="hero-next-link">
                  <time dateTime={nextEvent.startsAt}>{day.format(new Date(nextEvent.startsAt))}</time>
                  <span>{nextEvent.title}</span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              ) : (
                <span className="hero-next-none">Announced soon</span>
              )}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
