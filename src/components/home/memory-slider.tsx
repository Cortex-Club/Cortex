"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react";
import { MemoryShelf } from "./memory-shelf";
import type { Memory } from "@/server/memories";

/**
 * Phones: the homepage memories as a one-at-a-time slider of landscape cards. Swipe, or use the arrows; the
 * counter and dots follow the scroll position. Swipe scrolling is native and has no forced snap points.
 */
export function MemorySlider({ memories }: { memories: Memory[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const n = memories.length;
  const list = () => wrap.current?.querySelector<HTMLUListElement>(".ps-slide") ?? null;
  const items = (ul: HTMLUListElement) => [...ul.children] as HTMLElement[];

  useEffect(() => {
    const ul = list();
    if (!ul) return;
    const sync = () => { // the card nearest the left edge is the current one
      const x = ul.scrollLeft;
      const all = items(ul);
      const first = all[0]?.offsetLeft ?? 0;
      let best = 0;
      all.forEach((c, k) => { if (Math.abs(c.offsetLeft - first - x) < Math.abs(all[best].offsetLeft - first - x)) best = k; });
      setI(best);
    };
    // Update once the slide has settled, so the counter never changes layout mid-animation.
    let t: ReturnType<typeof setTimeout> | undefined;
    const settle = () => { clearTimeout(t); t = setTimeout(sync, 120); };
    ul.addEventListener("scroll", settle, { passive: true });
    return () => { clearTimeout(t); ul.removeEventListener("scroll", settle); };
  }, []);

  const go = (k: number) => {
    const ul = list();
    if (!ul) return;
    const all = items(ul);
    const t = Math.max(0, Math.min(n - 1, k));
    ul.scrollTo({ left: all[t].offsetLeft - all[0].offsetLeft, behavior: "smooth" });
  };

  return (
    <div ref={wrap} className="mslide">
      <MemoryShelf memories={memories} layout="slide" />
      {n > 1 && (
        <div className="mslide-bar">
          <span className="mslide-dots" aria-hidden="true">{memories.map((m, k) => <i key={m.slug} className={k === i ? "on" : undefined} />)}</span>
          <span className="mslide-count" aria-live="polite">{i + 1} / {n}</span>
          <button type="button" className="mslide-btn" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous event"><ArrowLeft size={18} /></button>
          <button type="button" className="mslide-btn" onClick={() => go(i + 1)} disabled={i === n - 1} aria-label="Next event"><ArrowRight size={18} /></button>
        </div>
      )}
    </div>
  );
}
