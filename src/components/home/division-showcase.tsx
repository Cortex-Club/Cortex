"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";
import { DivisionLogos } from "./division-logos";

export type ShowcaseDivision = { id: string; slug: string; name: string; tagline: string | null; description: string | null };

const pad = (i: number) => String(i + 1).padStart(2, "0");

const Num = ({ i, className }: { i: number; className: string }) => (
  <span className={className} aria-hidden="true"><span className="o">{pad(i)}</span><span className="f">{pad(i)}</span></span>
);

export function DivisionShowcase({ divisions }: { divisions: ShowcaseDivision[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);

  useGSAP(() => {
    if (reducedMotion()) return;
    gsap.from(".dck-card", { y: 24, opacity: 0, stagger: 0.08, duration: 0.7, ease: "power2.out",
      scrollTrigger: { trigger: ".dck", start: "top 85%", once: true } });
  }, { scope: root });

  return (
    <div ref={root}>
      <div className="dck">
        {divisions.map((d, i) => (
          <article key={d.id} className={`dck-card${active === i ? " on" : ""}`}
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
                <Link href={`/members?division=${d.slug}`} className="dck-go">View members <ArrowRight size={14} aria-hidden="true" /></Link>
              </div>
            </div>
          </article>
        ))}
      </div>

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
      </div>
    </div>
  );
}
