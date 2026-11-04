"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { whenHydrated } from "./when-hydrated";

/** Largest offset (px) any layer may travel, so no layer can drift out of its section. */
const MAX_SHIFT = 420;

type Layer = { el: HTMLElement; anchor: Element; speed: number; visible: boolean };

/**
 * Scroll-driven parallax. Opt in from markup:
 *
 *   data-parallax="0.25"        translate this element vertically by (offset * speed)
 *   data-parallax-var="0.14"    only write --sp on this element (for pseudo-elements to use)
 * Positive speeds lag behind the page (background feel), negative speeds move ahead of it.
 * Every layer follows its section's viewport position, so scrolling upward reverses
 * downward motion with the same strength.
 * The offset is written to `--sp` and applied with the standalone CSS `translate` property
 * (see globals.css), so it composes with existing `transform`s and animations.
 * Does nothing when the visitor prefers reduced motion.
 */
export function ScrollParallax() {
  const path = usePathname();

  // Writes --sp onto page content, so it must wait until that content has hydrated.
  useEffect(() => whenHydrated(setupParallax), [path]);

  return null;
}

function setupParallax(): (() => void) | void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-parallax], [data-parallax-var]"));
  if (!nodes.length) return;

  const layers: Layer[] = [];
  for (const el of nodes) {
    const speed = parseFloat(el.dataset.parallax ?? el.dataset.parallaxVar ?? "");
    if (!Number.isFinite(speed)) continue;
    layers.push({
      el,
      speed,
      anchor: el.hasAttribute("data-parallax-var") ? el : (el.closest("section") ?? el.parentElement ?? el),
      visible: false,
    });
  }
  if (!layers.length) return;

  const anchors = new Map<Element, Layer[]>();
  for (const layer of layers) {
    const group = anchors.get(layer.anchor);
    if (group) group.push(layer);
    else anchors.set(layer.anchor, [layer]);
  }
  const root = document.documentElement;
  let raf = 0;

  const update = () => {
    raf = 0;
    const vh = window.innerHeight;
    const damp = window.innerWidth < 700 ? 0.72 : 1;
    // Measure each visible section once, then update its associated layers.
    for (const [anchor, anchoredLayers] of anchors) {
      if (!anchoredLayers.some((layer) => layer.visible)) continue;
      const r = anchor.getBoundingClientRect();
      const viewportOffset = vh / 2 - (r.top + r.height / 2);
      for (const layer of anchoredLayers) {
        if (!layer.visible) continue;
        const shift = Math.max(-MAX_SHIFT, Math.min(MAX_SHIFT, viewportOffset * layer.speed * damp));
        layer.el.style.setProperty("--sp", `${shift.toFixed(1)}px`);
      }
    }
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };

  // Only layers whose section is near the viewport are updated.
  const observer = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) anchors.get(entry.target)?.forEach((layer) => { layer.visible = entry.isIntersecting; });
        schedule();
      }, { rootMargin: "200px 0px" })
    : null;
  if (observer) anchors.forEach((_, anchor) => observer.observe(anchor));
  else layers.forEach((layer) => { layer.visible = true; });

  root.classList.add("parallax-ready");
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  schedule();

  return () => {
    observer?.disconnect();
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    cancelAnimationFrame(raf);
    root.classList.remove("parallax-ready");
    layers.forEach((layer) => layer.el.style.removeProperty("--sp"));
  };
}
