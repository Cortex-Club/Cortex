"use client";

import { useEffect, useRef } from "react";

/** Soft accent halo follows the pointer on fine-pointer devices without replacing the native cursor. */
export function CursorGlow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let x = -100, y = -100, tx = x, ty = y;
    const tick = () => {
      x += (tx - x) * 0.16;
      y += (ty - y) * 0.16;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (Math.abs(tx - x) + Math.abs(ty - y) > 0.3) raf = requestAnimationFrame(tick);
      else raf = 0;
    };
    const move = (event: PointerEvent) => {
      tx = event.clientX;
      ty = event.clientY;
      el.dataset.active = "true";
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const leave = () => { el.dataset.active = "false"; };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      cancelAnimationFrame(raf);
    };
  }, []);
  return <div ref={ref} className="cursor-glow" aria-hidden="true"><span /></div>;
}
