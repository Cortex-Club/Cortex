"use client";

import { useRef } from "react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";

/**
 * The scroll tagline. The section pins (about half a screen of scrolling per word) and each word takes the whole screen in turn: it rises in from blur,
 * holds, then dissolves upward as the next one arrives. The last line stays. With reduced motion the words
 * are simply listed.
 */
export function Tagline({ words, final }: { words: string[]; final: string }) {
  const outer = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (reducedMotion()) return;
    const q = gsap.utils.selector(stage);
    const items = q(".tl-word");
    const mm = gsap.matchMedia();
    mm.add("(min-width: 768px)", () => {
      gsap.set(items, { opacity: 0, yPercent: 50, filter: "blur(16px)", scale: 0.94 });
      const tl = gsap.timeline({
        defaults: { ease: "power2.out", duration: 1 },
        scrollTrigger: { trigger: stage.current, start: "top top", end: () => `+=${innerHeight * (items.length * 0.55 + 0.3)}`, pin: true, scrub: 0.8, invalidateOnRefresh: true },
      });
      items.forEach((el, i) => {
        tl.to(el, { opacity: 1, yPercent: 0, filter: "blur(0px)", scale: 1 });
        if (i < items.length - 1) tl.to(el, { opacity: 0, yPercent: -50, filter: "blur(16px)", scale: 1.04, ease: "power2.in" }, "+=0.5");
      });
      tl.to(q(".tl-progress i"), { scaleX: 1, ease: "none", duration: tl.duration() }, 0);
      tl.to({}, { duration: 0.6 });
    });
    mm.add("(max-width: 767px)", () => {
      const tl = gsap.timeline({
        scrollTrigger: { trigger: stage.current, start: "top 90%", end: "bottom 45%", scrub: 0.55, invalidateOnRefresh: true },
      });
      items.forEach((el) => tl.fromTo(el, { opacity: 0.4, y: 14, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", ease: "none", duration: 0.35 }));
      tl.to(q(".tl-progress i"), { scaleX: 1, ease: "none", duration: tl.duration() }, 0);
    });
    return () => mm.revert();
  }, { scope: outer });

  return (
    <section ref={outer} className="tagline" data-scene="tagline" aria-label={`${words.join(" ")} ${final}`}>
      <div ref={stage} className="tl-stage">
        <div className="tl-words" aria-hidden="true">
          {words.map((w) => <span key={w} className="tl-word">{w}</span>)}
          <span className="tl-word tl-final">{final.split(" ").slice(0, -1).join(" ")} <em>{final.split(" ").slice(-1)}</em></span>
        </div>
        <div className="tl-progress" aria-hidden="true"><i /></div>
      </div>
    </section>
  );
}
