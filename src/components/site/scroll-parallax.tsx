"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Largest offset (px) any layer may travel, so no layer can drift out of its section. */
const MAX_SHIFT = 240;

type Layer = { el: HTMLElement; anchor: Element; speed: number; fromTop: boolean; visible: boolean };

/**
 * Scroll-driven parallax. Opt in from markup:
 *
 *   data-parallax="0.25"        translate this element vertically by (offset * speed)
 *   data-parallax-var="0.14"    only write --sp on this element (for pseudo-elements to use)
 *   data-parallax-origin="top"  measure from page scroll (hero layers) instead of from the
 *                               distance between the section and the viewport centre
 *
 * Positive speeds lag behind the page (background feel), negative speeds move ahead of it.
 * The offset is written to `--sp` and applied with the standalone CSS `translate` property
 * (see globals.css), so it composes with existing `transform`s and animations.
 * Does nothing when the visitor prefers reduced motion.
 */
export function ScrollParallax() {
  const path = usePathname();

  useEffect(() => {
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
        fromTop: el.dataset.parallaxOrigin === "top",
        anchor: el.hasAttribute("data-parallax-var") ? el : (el.closest("section") ?? el.parentElement ?? el),
        visible: false,
      });
    }
    if (!layers.length) return;

    const root = document.documentElement;
    let raf = 0;

    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      const y = window.scrollY;
      const damp = window.innerWidth < 700 ? 0.5 : 1;
      for (const layer of layers) {
        if (!layer.visible) continue;
        let shift: number;
        if (layer.fromTop) {
          shift = Math.max(0, y) * layer.speed;
        } else {
          const r = layer.anchor.getBoundingClientRect();
          shift = (vh / 2 - (r.top + r.height / 2)) * layer.speed;
        }
        shift = Math.max(-MAX_SHIFT, Math.min(MAX_SHIFT, shift * damp));
        layer.el.style.setProperty("--sp", `${shift.toFixed(1)}px`);
      }
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };

    // Only layers whose section is near the viewport are updated.
    const anchors = new Map<Element, Layer[]>();
    for (const layer of layers) anchors.set(layer.anchor, [...(anchors.get(layer.anchor) ?? []), layer]);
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
  }, [path]);

  return null;
}
