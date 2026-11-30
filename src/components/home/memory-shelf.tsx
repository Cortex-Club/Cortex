"use client";

import Link from "next/link";
import { useRef } from "react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";
import type { Memory } from "@/server/memories";

/**
 * Event memories as a photo strip: one tall photo per event in its own colours, slightly dimmed at rest. On
 * hover the photo brightens and eases in, a few more frames from the album rise in, and the title lifts. While the
 * page scrolls each photo drifts inside its frame (GSAP parallax). `row` is one horizontal, snapping strip; `grid`
 * wraps (the /memories page); `slide` is the phone slider (see MemorySlider). On phones every layout uses landscape
 * cards (cover left, details right).
 */
export function MemoryShelf({ memories, layout = "row" }: { memories: Memory[]; layout?: "row" | "grid" | "slide" }) {
  const root = useRef<HTMLUListElement>(null);

  useGSAP(() => {
    if (reducedMotion()) return;
    for (const img of gsap.utils.toArray<HTMLElement>(".ps-img", root.current)) {
      gsap.fromTo(img, { yPercent: -7 }, { yPercent: 7, ease: "none", scrollTrigger: { trigger: img.parentElement, start: "top bottom", end: "bottom top", scrub: true } });
    }
  }, { scope: root });

  return (
    <ul ref={root} className={`ps ps-${layout}`} role="list">
      {memories.map((m) => (
        <li key={m.slug} className="ps-item">
          <Link href={`/memories/${m.slug}`} className="ps-card" aria-label={`${m.title}, ${m.date}: ${m.photos.length} photos`}>
            <span className="ps-frame" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="ps-img" src={m.cover} alt="" loading="lazy" />
            </span>
            <span className="ps-top"><span>{m.category}</span><span>{m.date}</span></span>
            <span className="ps-bottom">
              {m.photos.length > 1 && (
                <span className="ps-thumbs" aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {m.photos.filter((p) => p !== m.cover).slice(0, 3).map((p, k) => <img key={p} src={p} alt="" loading="lazy" style={{ ["--k" as string]: k }} />)}
                </span>
              )}
              <span className="ps-title">{m.title}</span>
              <span className="ps-count">{m.photos.length} {m.photos.length === 1 ? "photo" : "photos"} <span aria-hidden="true">→</span></span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The newest album, given the room it deserves on the homepage: the cover on the left, the event and a mosaic of
 * the next frames on the right. The last mosaic tile carries the "+N" count of photos not shown.
 */
export function MemoryFeature({ memory: m }: { memory: Memory }) {
  const tiles = m.photos.filter((p) => p !== m.cover).slice(0, 4);
  const more = m.photos.length - 1 - tiles.length;
  return (
    <Link href={`/memories/${m.slug}`} className="mf" aria-label={`${m.title}, ${m.date}: open the album of ${m.photos.length} photos`}>
      <span className="mf-cover" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={m.cover} alt="" loading="lazy" />
      </span>
      <span className="mf-body">
        <span className="mf-meta"><span>{m.category}</span><span>{m.date}</span></span>
        <span className="mf-title">{m.title}</span>
        {tiles.length > 0 && (
          <span className="mf-mosaic" aria-hidden="true">
            {tiles.map((p, k) => (
              <span key={p} className="mf-tile">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="" loading="lazy" />
                {k === tiles.length - 1 && more > 0 && <span className="mf-more">+{more}</span>}
              </span>
            ))}
          </span>
        )}
        <span className="mf-cta">Open album · {m.photos.length} {m.photos.length === 1 ? "photo" : "photos"} <span aria-hidden="true">→</span></span>
      </span>
    </Link>
  );
}
