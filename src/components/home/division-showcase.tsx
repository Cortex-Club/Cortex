"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";
import { DivisionLogos } from "./division-logos";

export type ShowcaseDivision = { id: string; slug: string; name: string; tagline: string | null; description: string | null };

const pad = (i: number) => String(i + 1).padStart(2, "0");

/** The big number: an outline, with a solid red copy on top that GSAP reveals from the bottom. */
const Num = ({ i, className }: { i: number; className: string }) => (
  <span className={className} aria-hidden="true"><span className="o">{pad(i)}</span><span className="f">{pad(i)}</span></span>
);

/**
 * Divisions, two ways from the same data.
 * Phones: the section pins and slides sideways through one panel per division; each huge number fills red as its
 * panel reaches the middle, and a line along the bottom tracks the way through.
 * Wider screens: three cards in a fanned stack (2 overlaps 1, 3 overlaps 2). Clicking one brings it forward: it
 * lifts, its number fills red and its details open, while the others step back. Click it again to put it back.
 */
export function DivisionShowcase({ divisions }: { divisions: ShowcaseDivision[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const n = divisions.length;

  // Scroll-driven parts: the phone slider and the desktop entrance.
  useGSAP(() => {
    if (reducedMotion()) return;
    const mm = gsap.matchMedia();
    mm.add("(max-width: 640px)", () => {
      const el = root.current!.querySelector<HTMLElement>(".dsl")!;
      const track = el.querySelector<HTMLElement>(".dsl-track")!;
      const section = el.closest("section") ?? el;
      el.classList.add("is-live");
      const dist = () => track.scrollWidth - window.innerWidth;
      const slide = gsap.to(track, {
        x: () => -dist(), ease: "none",
        scrollTrigger: { trigger: section, start: "top top", end: () => `+=${dist()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true,
          snap: n > 1 ? { snapTo: 1 / (n - 1), duration: 0.4, ease: "power1.inOut" } : undefined,
          onUpdate: (st) => gsap.set(el.querySelector(".dsl-bar i"), { scaleX: st.progress }) },
      });
      gsap.utils.toArray<HTMLElement>(".dsl-panel", el).forEach((p, i) => {
        const st = i === 0 ? { trigger: section, start: "top 70%", end: "top top", scrub: true }
          : { trigger: p, containerAnimation: slide, start: "left 75%", end: "left 15%", scrub: true };
        gsap.fromTo(p.querySelector(".dsl-num .f"), { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", ease: "none", scrollTrigger: st });
        gsap.from(p.querySelectorAll(".dsl-info > *"), { y: 28, opacity: 0, stagger: 0.06, ease: "none", scrollTrigger: { ...st } });
      });
      return () => el.classList.remove("is-live");
    });
    mm.add("(min-width: 641px)", () => {
      gsap.from(".dck-card", { xPercent: 30, y: 40, rotate: 3, opacity: 0, stagger: 0.12, duration: 1.3, ease: "expo.out",
        scrollTrigger: { trigger: ".dck", start: "top 80%", once: true } });
    });
    return () => mm.revert();
  }, { scope: root });

  // Desktop click: bring the chosen card forward, put the rest back.
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(max-width: 640px)").matches) return;
    const fast = reducedMotion() ? 0 : 1;
    gsap.utils.toArray<HTMLElement>(".dck-card", el).forEach((card, i) => {
      const on = i === active;
      const dim = active !== null && !on;
      gsap.set(card, { zIndex: on ? 10 : i + 1 });
      gsap.to(card, { y: on ? -18 : 0, scale: on ? 1.03 : dim ? 0.97 : 1, filter: `brightness(${dim ? 0.55 : 1})`, duration: 0.8 * fast, ease: "expo.out" });
      gsap.to(card.querySelector(".dck-num .f"), { clipPath: on ? "inset(0% 0 0 0)" : "inset(100% 0 0 0)", duration: 0.9 * fast, ease: "expo.inOut" });
      const more = card.querySelector<HTMLElement>(".dck-more")!;
      if (on) {
        gsap.to(more, { height: "auto", duration: 0.6 * fast, ease: "expo.out" });
        gsap.fromTo(more.children, { y: 16, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.07, duration: 0.6 * fast, delay: 0.15 * fast, ease: "expo.out" });
      } else {
        gsap.to(more, { height: 0, duration: 0.45 * fast, ease: "power2.inOut" });
      }
    });
  }, [active]);

  return (
    <div ref={root}>
      {/* Wider screens */}
      <div className="dck" style={{ ["--n" as string]: n }}>
        {divisions.map((d, i) => (
          <article key={d.id} className={`dck-card${active === i ? " on" : ""}`} style={{ ["--i" as string]: i, zIndex: i + 1 }}
            onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) setActive(active === i ? null : i); }}>
            <Num i={i} className="dck-num" />
            <DivisionLogos slug={d.slug} name={d.name} />
            <div className="dck-body">
              {d.tagline && <p className="dck-tag">{d.tagline}</p>}
              <h3 className="dck-name">
                <button type="button" aria-expanded={active === i} onClick={(e) => { e.stopPropagation(); setActive(active === i ? null : i); }}>{d.name}</button>
              </h3>
              <div className="dck-more">
                {d.description && <p className="dck-desc">{d.description}</p>}
                <Link href={`/members?division=${d.slug}`} className="dck-go" tabIndex={active === i ? 0 : -1}>View members <ArrowRight size={14} aria-hidden="true" /></Link>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Phones */}
      <div className="dsl">
        <div className="dsl-track">
          {divisions.map((d, i) => (
            <article key={d.id} className="dsl-panel">
              <Num i={i} className="dsl-num" />
              <div className="dsl-info">
                {d.tagline && <p className="dsl-tag">{d.tagline}</p>}
                <h3 className="dsl-name">{d.name}</h3>
                {d.description && <p className="dsl-desc">{d.description}</p>}
                <Link href={`/members?division=${d.slug}`} className="dsl-go">View members <ArrowRight size={14} aria-hidden="true" /></Link>
              </div>
            </article>
          ))}
        </div>
        <div className="dsl-bar" aria-hidden="true"><i /></div>
      </div>
    </div>
  );
}
