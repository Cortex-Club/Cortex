"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";

const RobotScene = dynamic(() => import("@/components/brand/robot-hero-3d").then((mod) => mod.RobotHero3D), { ssr: false });

/** Scroll turns the shaded robot while it stays composed inside the hero artwork. */
export function RobotHeroScene() {
  const progress = useRef(0);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hero = stage.current?.closest<HTMLElement>(".hero");
    if (!hero || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      progress.current = Math.max(0, Math.min(1, window.scrollY / Math.max(1, hero.offsetHeight)));
      hero.style.setProperty("--hero-robot-shift", `${progress.current * 7}svh`);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf);
      hero.style.removeProperty("--hero-robot-shift");
    };
  }, []);

  return <div ref={stage} className="hero-robot-stage" aria-hidden="true"><RobotScene scrollProgress={progress} /></div>;
}
