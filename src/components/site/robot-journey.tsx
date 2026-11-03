"use client";

import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";

const RobotScene = dynamic(() => import("@/components/brand/robot-hero-3d").then((mod) => mod.RobotHero3D), { ssr: false });

/** Keeps the depth-shaded robot in view while it slowly turns along the homepage journey. */
export function RobotJourney() {
  const [mounted, setMounted] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const progress = useRef(0);

  useEffect(() => {
    setMounted(true);
    const el = layer.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--journey-top", "4svh");
      el.style.setProperty("--journey-alpha", ".86");
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, window.scrollY / max));
      progress.current = p;
      const travel = window.innerWidth < 700 ? 13 : 29;
      el.style.setProperty("--journey-top", `${4 + travel * p}svh`);
      el.style.setProperty("--journey-alpha", String(0.86 - p * 0.28));
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf);
    };
  }, [mounted]);

  if (!mounted || typeof document === "undefined") return null;
  return createPortal(
    <div ref={layer} className="robot-journey" aria-hidden="true">
      <RobotScene className="robot-journey-model" scrollProgress={progress} />
    </div>,
    document.body,
  );
}
