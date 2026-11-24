"use client";

import { useRef, type ReactNode } from "react";

/**
 * A grid whose children light up under the cursor: each child gets --mx/--my (pointer position inside it), which the
 * CSS uses for a soft spotlight and to reveal the dot grid. One listener for the whole grid; nothing on touch.
 */
export function SpotGrid({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    for (const el of ref.current?.children ?? []) {
      const r = el.getBoundingClientRect();
      (el as HTMLElement).style.setProperty("--mx", `${e.clientX - r.left}px`);
      (el as HTMLElement).style.setProperty("--my", `${e.clientY - r.top}px`);
    }
  };
  return <div ref={ref} className={className} onPointerMove={move}>{children}</div>;
}
