"use client";

import { useRef } from "react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";

/** A number that counts up once when it first renders. The real value is in the markup from the start (no layout shift, no JS needed to read it). */
export function CountUp({ n }: { n: number }) {
  const el = useRef<HTMLElement>(null);
  useGSAP(() => {
    if (reducedMotion() || n < 2 || !el.current) return;
    const o = { v: 0 };
    gsap.to(o, { v: n, duration: Math.min(1.1, 0.5 + n / 400), ease: "power3.out", onUpdate: () => { if (el.current) el.current.textContent = Math.round(o.v).toLocaleString("en-IN"); } });
  }, [n]);
  return <b ref={el}>{n.toLocaleString("en-IN")}</b>;
}
