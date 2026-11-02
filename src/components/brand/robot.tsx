"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

/** Shared transparent robot artwork, with restrained desktop parallax on the hero image. */
export function Robot({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    const hero = el.closest<HTMLElement>(".hero");
    let raf = 0;
    let tx = 0, ty = 0, cx = 0, cy = 0;
    const tick = () => {
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      el.style.setProperty("--rx", cx.toFixed(3));
      el.style.setProperty("--ry", cy.toFixed(3));
      hero?.style.setProperty("--parallax-x", `${(cx * 4).toFixed(2)}px`);
      hero?.style.setProperty("--parallax-y", `${(cy * 3).toFixed(2)}px`);
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(tick) : 0;
    };
    const move = (event: PointerEvent) => {
      const bounds = hero?.getBoundingClientRect();
      if (!bounds) return;
      tx = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width) * 2 - 1));
      ty = Math.max(-1, Math.min(1, ((event.clientY - bounds.top) / bounds.height) * 2 - 1));
      if (!raf) raf = requestAnimationFrame(tick);
    };

    if (!hero) return;
    const leave = () => {
      tx = 0;
      ty = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    hero.addEventListener("pointermove", move, { passive: true });
    hero.addEventListener("pointerleave", leave, { passive: true });
    return () => {
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", leave);
      cancelAnimationFrame(raf);
      hero?.style.removeProperty("--parallax-x");
      hero?.style.removeProperty("--parallax-y");
    };
  }, []);

  return (
    <div ref={ref} className={`robot ${className}`} aria-hidden="true">
      <Image
        className="robot-art robot-art-dark"
        src="/cortex-robot-dark.png"
        width={887}
        height={887}
        alt=""
        sizes="(max-width: 860px) 118vw, 48vw"
        loading="eager"
      />
      <Image
        className="robot-art robot-art-light"
        src="/cortex-robot-light.png"
        width={887}
        height={887}
        alt=""
        sizes="(max-width: 860px) 118vw, 48vw"
        loading="eager"
      />
      <span className="robot-eye-glow" />
      <span className="robot-laser" />
    </div>
  );
}
