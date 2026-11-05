"use client";

import { useRef } from "react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";

/** The oversized CORTEX sign-off: letters rise from below the footer edge as it scrolls into view. */
export function FooterMark() {
  const ref = useRef<HTMLParagraphElement>(null);
  useGSAP(() => {
    if (reducedMotion()) return;
    gsap.from(ref.current!.children, {
      yPercent: 100,
      ease: "none",
      stagger: 0.05,
      scrollTrigger: { trigger: ref.current, start: "top bottom", end: "bottom bottom", scrub: 0.6 },
    });
  }, { scope: ref });
  return (
    <p ref={ref} className="footer-mark" aria-hidden="true">
      {"CORTEX".split("").map((ch, i) => <span key={i} className={ch === "X" ? "accent" : undefined}>{ch}</span>)}
    </p>
  );
}
