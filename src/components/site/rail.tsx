"use client";

import { useEffect, useState } from "react";
import { MazeC } from "../brand/logo";

const IDS = ["top", "about", "divisions", "team", "insights", "research", "learn", "problems", "join", "contact"];

/** Fixed left rail (wide screens, home page): maze mark, vertical wordmark and a quiet section counter. */
export function Rail() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const els = IDS.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setI(IDS.indexOf(e.target.id));
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <aside className="rail" aria-hidden="true">
      <MazeC className="rail-c" />
      <span className="vert">Cortex</span>
      <span className="count"><b>{pad(i + 1)}</b> / {pad(IDS.length)}</span>
    </aside>
  );
}
