"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

/** Adds a restrained fine-pointer response to the existing hero artwork. */
export function HeroArt({ children }: { children: ReactNode }) {
  const artRef = useRef<HTMLDivElement>(null);

  function followPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const art = artRef.current;
    if (!art) return;

    const bounds = art.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    art.style.setProperty("--hero-robot-x", `${((x - 0.5) * 8).toFixed(1)}px`);
    art.style.setProperty("--hero-robot-y", `${((y - 0.5) * 6).toFixed(1)}px`);
    art.style.setProperty("--hero-aura-x", `${(x * 100).toFixed(1)}%`);
    art.style.setProperty("--hero-aura-y", `${(y * 100).toFixed(1)}%`);
    art.classList.add("is-pointer-active");
  }

  function resetPointer() {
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
