"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";

export type StoryDivision = { id: string; slug: string; name: string; tagline: string | null; description: string | null };

/**
 * Phones only: the divisions told one at a time. The section pins under the header while a line on the left fills
 * with the scroll; each division rises in as the one before it lifts away. Without JS or with reduced motion it is a
 * plain list beside the line.
 */
export function DivisionStory({ divisions }: { divisions: StoryDivision[] }) {
  const root = useRef<HTMLDivElement>(null);
  const n = divisions.length;

  useGSAP(() => {
    if (reducedMotion() || n < 2) return;
    const mm = gsap.matchMedia();
    mm.add("(max-width: 640px)", () => {
      const el = root.current!;
      const q = gsap.utils.selector(el);
      const items = q(".dvs-item");
      const count = q(".dvs-count b")[0] as HTMLElement;
      el.classList.add("is-live");
      gsap.set(items.slice(1), { autoAlpha: 0, y: 60 });
      const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 64;
      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        scrollTrigger: {
          trigger: el.closest("section") ?? el, start: `top top+=${header}`, end: () => `+=${window.innerHeight * 0.7 * (n - 1)}`,
          pin: true, scrub: 0.6, snap: { snapTo: 1 / (n - 1), duration: 0.4, ease: "power1.inOut" }, invalidateOnRefresh: true,
          onUpdate: (st) => { count.textContent = String(Math.min(n, Math.round(st.progress * (n - 1)) + 1)).padStart(2, "0"); },
        },
      });
      tl.fromTo(q(".dvs-fill"), { scaleY: 1 / n }, { scaleY: 1, ease: "none", duration: n - 1 }, 0);
      for (let i = 1; i < n; i++) {
        const at = i - 1;
        tl.to(items[i - 1], { autoAlpha: 0, y: -60, duration: 0.45, ease: "power2.in" }, at + 0.15)
          .to(items[i], { autoAlpha: 1, y: 0, duration: 0.55 }, at + 0.45)
          .from(gsap.utils.selector(items[i])(".dvs-name, .dvs-tag, .dvs-desc, .dvs-go"), { y: 24, opacity: 0, stagger: 0.08, duration: 0.4 }, at + 0.5)
          .to(q(".dvs-dot")[i], { backgroundColor: "var(--accent)", borderColor: "var(--accent)", scale: 1.25, duration: 0.2 }, at + 0.55);
      }
      return () => el.classList.remove("is-live");
    });
    return () => mm.revert();
  }, { scope: root });

  return (
    <div ref={root} className="dvs">
      <div className="dvs-rail" aria-hidden="true">
        <span className="dvs-fill" />
        {divisions.map((d, i) => <span key={d.id} className={`dvs-dot${i === 0 ? " on" : ""}`} style={{ top: `${n > 1 ? (i / (n - 1)) * 100 : 0}%` }} />)}
      </div>
      <p className="dvs-count" aria-hidden="true"><b>01</b> / {String(n).padStart(2, "0")}</p>
      <ol className="dvs-list" role="list">
        {divisions.map((d, i) => (
          <li key={d.id} className="dvs-item">
            <span className="dvs-num">{String(i + 1).padStart(2, "0")}</span>
            <h3 className="dvs-name">{d.name}</h3>
            {d.tagline && <p className="dvs-tag">{d.tagline}</p>}
            {d.description && <p className="dvs-desc">{d.description}</p>}
            <Link href={`/members?division=${d.slug}`} className="dvs-go">View members <ArrowRight size={14} aria-hidden="true" /></Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
