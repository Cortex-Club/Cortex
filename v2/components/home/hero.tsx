"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { ArrowDownRight } from "@phosphor-icons/react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";
import { LOADER_DONE } from "../site/loader";

/**
 * Home hero. Waits for the opening sequence, then the headline rises line by line while the robot settles in.
 * Scrolling away pushes the robot back and lifts the copy, so the hero hands off to the tagline instead of
 * simply scrolling off.
 */
export function Hero({ kicker, title, highlight, intro, cta, robot }: { kicker: string; title: string; highlight: string; intro: string; cta: string; robot: ReactNode }) {
  const root = useRef<HTMLElement>(null);

  useGSAP(() => {
    const q = gsap.utils.selector(root);
    if (reducedMotion()) return;
    const intro = gsap.timeline({ paused: true, defaults: { ease: "expo.out" } })
      .from(q(".hero-line > span"), { yPercent: 110, duration: 1.3, stagger: 0.09 })
      .from(q(".hero-kicker, .hero-sub, .hero-actions"), { y: 24, opacity: 0, duration: 1, stagger: 0.08 }, 0.35)
      .from(q(".hero-robot"), { opacity: 0, scale: 1.08, duration: 2, ease: "power3.out" }, 0);
    const play = () => intro.play();
    if (document.documentElement.dataset.loader === "1") window.addEventListener(LOADER_DONE, play, { once: true });
    else play();

    gsap.timeline({ scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: 0.5 } })
      .to(q(".hero-robot"), { scale: 0.86, yPercent: 12, opacity: 0.35, ease: "none" }, 0)
      .to(q(".hero-copy"), { yPercent: -28, opacity: 0, ease: "none" }, 0);
    return () => window.removeEventListener(LOADER_DONE, play);
  }, { scope: root });

  return (
    <section ref={root} className="hero" data-scene="hero" aria-labelledby="hero-title">
      <div className="hero-robot">{robot}</div>
      <div className="container hero-inner">
        <div className="hero-copy">
          <p className="hero-kicker eyebrow">{kicker}</p>
          <h1 id="hero-title" className="hero-title" aria-label={`${title} ${highlight}`}>
            <span className="hero-line" aria-hidden="true"><span>{title}</span></span>
            <span className="hero-line" aria-hidden="true"><span className="accent">{highlight}</span></span>
          </h1>
          <p className="hero-sub">{intro}</p>
          <div className="hero-actions">
            <Link href="/#about" className="btn primary">{cta} <ArrowDownRight className="btn-arrow" size={16} /></Link>
            <Link href="/events" className="link">Upcoming events</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
