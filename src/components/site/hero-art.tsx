"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

/** Adds a restrained fine-pointer response to the existing hero artwork. */
export function HeroArt({ children }: { children: ReactNode }) {
  const artRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);
  const pointRef = useRef({ x: 0, y: 0 });

  function followPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const art = artRef.current;
    if (!art) return;
    const bounds = art.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    pointRef.current = {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    };
    art.classList.add("is-pointer-active");
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      const { x, y } = pointRef.current;
      art.style.setProperty("--hero-robot-x", `${((x - 0.5) * 18).toFixed(1)}px`);
      art.style.setProperty("--hero-robot-y", `${((y - 0.5) * 12).toFixed(1)}px`);
      art.style.setProperty("--hero-aura-x", `${(x * 100).toFixed(1)}%`);
      art.style.setProperty("--hero-aura-y", `${(y * 100).toFixed(1)}%`);
      frameRef.current = null;
    });
  }

  function resetPointer() {
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    const art = artRef.current;
    if (!art) return;
    art.style.setProperty("--hero-robot-x", "0px");
    art.style.setProperty("--hero-robot-y", "0px");
    art.style.setProperty("--hero-aura-x", "68%");
    art.style.setProperty("--hero-aura-y", "42%");
    art.classList.remove("is-pointer-active");
  }

  return (
    <div
      ref={artRef}
      className="home-intro-art"
      data-parallax="0.08"
      aria-hidden="true"
      onPointerMove={followPointer}
      onPointerLeave={resetPointer}
    >
      {children}
    </div>
  );
}
