"use client";

import { useEffect, useRef } from "react";
import { Orbitron } from "next/font/google";

// The sign-off keeps its original Orbitron lettering; the font loads for the footer only.
const orbitron = Orbitron({ subsets: ["latin"], weight: "800", display: "swap", variable: "--font-footer-mark" });

/** The oversized CORTEX sign-off: letters rise from below the footer edge as it scrolls into view. */
export function FooterMark() {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let revert = () => {};
    let cancelled = false;
    // Loaded on demand: the mark sits at the very bottom, so GSAP stays out of the first download.
    import("../motion/gsap").then(({ gsap }) => {
      if (cancelled || !ref.current) return;
      const ctx = gsap.context(() => {
        gsap.from(ref.current!.children, {
          yPercent: 100,
          ease: "none",
          stagger: 0.05,
          scrollTrigger: { trigger: ref.current, start: "top bottom", end: "bottom bottom", scrub: 0.6 },
        });
      }, ref);
      revert = () => ctx.revert();
    });
    return () => { cancelled = true; revert(); };
  }, []);
  return (
    <p ref={ref} className={`footer-mark ${orbitron.variable}`} aria-hidden="true">
      {"CORTEX".split("").map((ch, i) => <span key={i} className={ch === "X" ? "accent" : undefined}>{ch}</span>)}
    </p>
  );
}
