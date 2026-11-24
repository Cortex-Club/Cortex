"use client";

import { useRef } from "react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";

/**
 * One large line that writes itself in, word by word, as it scrolls through the screen (scrubbed, no pin, no loop).
 * Words start as faint outlines of themselves; the last word lands in the accent.
 */
export function Statement({ text }: { text: string }) {
  const root = useRef<HTMLParagraphElement>(null);
  const words = text.split(/\s+/);

  useGSAP(() => {
    if (reducedMotion()) return;
    gsap.from(gsap.utils.selector(root)(".st-w"), {
      opacity: 0.12, yPercent: 18, ease: "none", stagger: 0.12,
      scrollTrigger: { trigger: root.current, start: "top 85%", end: "bottom 45%", scrub: 0.6 },
    });
  }, { scope: root });

  return (
    <div className="statement">
      <div className="container">
        <p ref={root} className="st-line">
          {words.map((w, i) => <span key={i} className={`st-w${i === words.length - 1 ? " st-last" : ""}`}>{w} </span>)}
        </p>
      </div>
    </div>
  );
}
