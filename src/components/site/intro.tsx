"use client";

import { useEffect } from "react";
import { MazeC } from "../brand/logo";

/**
 * Website-entry animation (~2.8s). The server renders it hidden; the inline script in <head> sets
 * html[data-intro="1"] before first paint only when the policy allows (see layout.tsx), so there is no flash,
 * no delay for reduced-motion users and nothing blocks the page if JavaScript is unavailable.
 * Sequence: typographic C + ORTEX → the C dissolves while the labyrinth C iris-opens in the same slot → tagline.
 */
export function Intro() {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.intro !== "1") return;
    try { sessionStorage.setItem("cortex-intro", "1"); } catch {}
    const end = () => {
      root.removeAttribute("data-intro");
      window.removeEventListener("keydown", onKey);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" || e.key === "Enter" || e.key === " ") end(); };
    window.addEventListener("keydown", onKey);
    const t = window.setTimeout(end, 3100);
    return () => { window.clearTimeout(t); window.removeEventListener("keydown", onKey); };
  }, []);

  return (
    <div className="intro" role="presentation" aria-hidden="true">
      <div className="intro-inner">
        <span className="wordmark">
          <span className="glyph-slot">
            <span className="glyph-c">C</span>
            <MazeC className="wm-c" />
          </span>
          <span className="wm-rest">ORTE<span className="wm-x accent">X</span></span>
        </span>
        <span className="intro-line" />
        <span className="intro-tag">Beyond the <b>obvious.</b></span>
      </div>
      <button type="button" className="intro-skip" onClick={() => document.documentElement.removeAttribute("data-intro")}>Skip</button>
    </div>
  );
}
