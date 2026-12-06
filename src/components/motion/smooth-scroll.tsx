"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import type Lenis from "lenis";

/**
 * Inertial scrolling (Lenis) is used on larger screens and driven by GSAP's ticker, so ScrollTrigger scenes read
 * the same smoothed position. Phones use native scrolling. Both modes respect reduced motion; route changes start
 * at the top and re-measure all triggers.
 */
export function SmoothScroll() {
  const path = usePathname();
  // Admin, Dashboard and Settings are forms, tables and a sidebar with its own scroll: native scrolling there.
  const app = /^\/(admin|dashboard)(\/|$)/.test(path);

  useEffect(() => {
    if (app || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Native touch scrolling stops at the position chosen by the user's gesture. ScrollTrigger
    // continues to drive the intentional pinned scenes when Lenis is disabled on phones.
    const mobile = window.matchMedia("(max-width: 767px)");
    let stop = () => {};
    let cancelled = false;
    let generation = 0;
    const configure = () => {
      const current = ++generation;
      stop();
      stop = () => {};
      if (mobile.matches) {
        void import("./gsap").then(({ ScrollTrigger }) => {
          if (!cancelled && current === generation) ScrollTrigger.refresh();
        });
        return;
      }
      // Lenis and GSAP arrive just after the page is interactive instead of in its first download.
      Promise.all([import("lenis"), import("./gsap")]).then(([{ default: Lenis }, { gsap, ScrollTrigger }]) => {
        if (cancelled || current !== generation || mobile.matches) return;
        const lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), anchors: { offset: -88 } });
        (window as unknown as { __lenis?: Lenis }).__lenis = lenis;
        lenis.on("scroll", ScrollTrigger.update);
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);
        stop = () => {
          gsap.ticker.remove(tick);
          lenis.destroy();
          delete (window as unknown as { __lenis?: Lenis }).__lenis;
        };
      });
    };
    configure();
    mobile.addEventListener("change", configure);
    return () => { cancelled = true; generation++; mobile.removeEventListener("change", configure); stop(); };
  }, [app]);

  useEffect(() => {
    if (!location.hash) {
      const lenis = (window as unknown as { __lenis?: Lenis }).__lenis;
      if (lenis) lenis.scrollTo(0, { immediate: true }); else window.scrollTo(0, 0);
    }
    // Pages with scroll scenes already have GSAP loaded; this only re-measures them.
    const id = window.setTimeout(() => import("./gsap").then(({ ScrollTrigger }) => ScrollTrigger.refresh()), 120);
    return () => window.clearTimeout(id);
  }, [path]);

  return null;
}
