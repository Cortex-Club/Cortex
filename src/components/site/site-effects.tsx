"use client";

import { useEffect, useState } from "react";

type ThemeTransition = { id: number; from: "light" | "dark"; reduced: boolean };

const glassTargets = [
  ".btn:not(.primary):not(.danger)",
  "button.icon-btn",
  ".team-gallery-arrow",
  ".team-profile-close",
  ".nav-more-trigger",
  ".interest-option",
  ".file-picker-button",
  ".md-toolbar button",
  ".seg button",
  ".tick",
  ".team-card-details",
].join(",");

function cursorContext(target: Element | null) {
  if (!target) return "default";
  if (target.closest(glassTargets)) return "glass";
  if (target.closest("a[href]")) return "link";
  if (target.closest("button, [role='button'], summary, input, select, textarea")) return "interactive";
  if (target.closest(".card, .panel, .team-gallery-card, article")) return "card";
  return "default";
}

export function SiteEffects() {
  const [transition, setTransition] = useState<ThemeTransition | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const pointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cursor = document.querySelector<HTMLElement>(".cortex-cursor");
    const trail = document.querySelector<HTMLElement>(".cortex-cursor-trail");
    let targetX = -100;
    let targetY = -100;
    let trailX = targetX;
    let trailY = targetY;
    let frame = 0;
    let lensTarget: HTMLElement | null = null;

    const clearLens = () => {
      lensTarget?.classList.remove("glass-lens-active");
      lensTarget = null;
    };
    const syncCursorSupport = () => {
      const enabled = pointer.matches && !reducedMotion.matches;
      root.classList.toggle("has-cortex-cursor", enabled);
      if (!enabled) {
        cursor?.classList.add("is-away");
        trail?.classList.add("is-away");
        clearLens();
      }
    };
    const animateTrail = () => {
      trailX += (targetX - trailX) * 0.19;
      trailY += (targetY - trailY) * 0.19;
      trail?.style.setProperty("--cursor-x", `${trailX}px`);
      trail?.style.setProperty("--cursor-y", `${trailY}px`);
      if (Math.abs(targetX - trailX) > 0.35 || Math.abs(targetY - trailY) > 0.35) {
        frame = window.requestAnimationFrame(animateTrail);
      } else {
        frame = 0;
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !pointer.matches || reducedMotion.matches) return;
      targetX = event.clientX;
      targetY = event.clientY;
      root.classList.remove("is-cursor-away");
      cursor?.classList.remove("is-away");
      trail?.classList.remove("is-away");
      cursor?.style.setProperty("--cursor-x", `${targetX}px`);
      cursor?.style.setProperty("--cursor-y", `${targetY}px`);
      const target = event.target instanceof Element ? event.target : null;
      cursor?.setAttribute("data-context", cursorContext(target));

      const nextLens = target?.closest<HTMLElement>(glassTargets) ?? null;
      if (nextLens !== lensTarget) {
        clearLens();
        lensTarget = nextLens;
        lensTarget?.classList.add("glass-lens-active");
      }
      if (lensTarget) {
        const bounds = lensTarget.getBoundingClientRect();
        lensTarget.style.setProperty("--glass-lens-x", `${Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100))}%`);
        lensTarget.style.setProperty("--glass-lens-y", `${Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100))}%`);
      }
      if (!frame) frame = window.requestAnimationFrame(animateTrail);
    };
    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget !== null) return;
      root.classList.add("is-cursor-away");
      cursor?.classList.add("is-away");
      trail?.classList.add("is-away");
      cursor?.setAttribute("data-context", "default");
      clearLens();
    };
    syncCursorSupport();
    pointer.addEventListener("change", syncCursorSupport);
    reducedMotion.addEventListener("change", syncCursorSupport);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });

    const onThemeTransition = (event: Event) => {
      const detail = (event as CustomEvent<{ from: "light" | "dark"; reduced: boolean }>).detail;
      if (!detail) return;
      const id = Date.now();
      setTransition({ id, ...detail });
      window.setTimeout(() => setTransition((current) => current?.id === id ? null : current), detail.reduced ? 200 : 940);
    };
    window.addEventListener("cortex-theme-transition", onThemeTransition);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      pointer.removeEventListener("change", syncCursorSupport);
      reducedMotion.removeEventListener("change", syncCursorSupport);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("cortex-theme-transition", onThemeTransition);
      root.classList.remove("has-cortex-cursor", "is-cursor-away");
      clearLens();
    };
  }, []);

  return (
    <>
      <span className="cortex-cursor-trail is-away" aria-hidden="true" />
      <span className="cortex-cursor is-away" data-context="default" aria-hidden="true"><span /></span>
      {transition && (
        <div className={`theme-shatter${transition.reduced ? " is-reduced" : ""}`} data-from-theme={transition.from} aria-hidden="true">
          {!transition.reduced && (
            <>
              <svg className="theme-shatter-glass" viewBox="0 0 100 100" preserveAspectRatio="none">
                <polygon className="theme-shard shard-a" points="0,0 29,0 24,19 35,35 18,48 0,37" />
                <polygon className="theme-shard shard-b" points="29,0 62,0 55,18 35,35 24,19" />
                <polygon className="theme-shard shard-c" points="62,0 100,0 100,27 78,28 55,18" />
                <polygon className="theme-shard shard-d" points="0,37 18,48 35,35 48,56 29,72 0,69" />
                <polygon className="theme-shard shard-e" points="35,35 55,18 78,28 71,48 48,56" />
                <polygon className="theme-shard shard-f" points="78,28 100,27 100,66 80,63 71,48" />
                <polygon className="theme-shard shard-g" points="0,69 29,72 42,100 0,100" />
                <polygon className="theme-shard shard-h" points="29,72 48,56 71,48 80,63 73,100 42,100" />
                <polygon className="theme-shard shard-i" points="80,63 100,66 100,100 73,100" />
                <g className="theme-cracks" fill="none">
                  <path pathLength="1" d="M0 37 18 48 24 19 35 35 29 0" />
                  <path pathLength="1" d="M18 48 35 35 48 56 55 18 62 0" />
                  <path pathLength="1" d="M48 56 71 48 78 28 100 27" />
                  <path pathLength="1" d="M0 69 29 72 48 56 73 100" />
                  <path pathLength="1" d="M71 48 80 63 100 66" />
                </g>
              </svg>
              <span className="theme-shatter-flash" />
            </>
          )}
        </div>
      )}
    </>
  );
}
