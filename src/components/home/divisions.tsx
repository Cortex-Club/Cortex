"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowUpRight, Cpu, Cube, Code } from "@phosphor-icons/react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";

type Division = { id: string; slug: string; name: string; tagline: string | null; description: string | null };
const ICONS = [Cpu, Cube, Code];

/**
 * Divisions as a horizontal reel: the section pins and vertical scrolling pans the panels sideways.
 * Below 768px (or with reduced motion) the panels simply stack.
 */
export function Divisions({ title, blurb, divisions }: { title: string; blurb: string; divisions: Division[] }) {
  const outer = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (reducedMotion()) return;
    const mm = gsap.matchMedia();
    mm.add("(min-width: 768px)", () => {
      const distance = () => track.current!.scrollWidth - window.innerWidth;
      gsap.to(track.current, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: { trigger: pin.current, start: "top top", end: () => `+=${distance()}`, pin: true, scrub: 1, invalidateOnRefresh: true },
      });
    });
    return () => mm.revert();
  }, { scope: outer });

  return (
    <section ref={outer} className="divisions" id="divisions" data-scene="divisions" aria-labelledby="div-h">
      <div ref={pin} className="div-pin">
        <div ref={track} className="div-track">
          <div className="div-intro">
            <h2 id="div-h">{title}</h2>
            <p className="muted">{blurb}</p>
          </div>
          {divisions.map((d, i) => {
            const Icon = ICONS[i % ICONS.length];
            return (
              <article key={d.id} className="div-panel">
                <Icon size={40} weight="thin" className="div-icon" aria-hidden="true" />
                <div>
                  <h3>{d.name}</h3>
                  {d.tagline && <p className="div-tagline">{d.tagline}</p>}
                  <p className="muted">{d.description}</p>
                </div>
                <Link className="link" href={`/members?division=${d.slug}`}>View members <ArrowUpRight size={14} /></Link>
                <span className="div-ghost" aria-hidden="true">{d.name.split(" ").pop()}</span>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
