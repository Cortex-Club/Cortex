"use client";

import { useEffect, useRef } from "react";

/**
 * The CORTEX humanoid, drawn as layered SVG so the very same asset is used on desktop, mobile and in both
 * themes — only crop, scale, lighting and background treatment change (see .robot rules in globals.css).
 *
 * Deliberately restrained: gunmetal armour, hairline rim light and a thin red visor, faded into the page.
 * This is an illustration, not a rigged 3D model, so the pointer interaction is a small parallax (head,
 * neck and shoulders drift a few pixels), not real rotation. docs/ROBOT.md lists what genuine 3D needs.
 */
export function Robot({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let raf = 0;
    let tx = 0, ty = 0, cx = 0, cy = 0;
    const tick = () => {
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      el.style.setProperty("--rx", cx.toFixed(3));
      el.style.setProperty("--ry", cy.toFixed(3));
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={ref} className={`robot ${className}`} aria-hidden="true">
      <svg viewBox="0 0 640 760" preserveAspectRatio="xMaxYMid meet" focusable="false">
        <defs>
          <linearGradient id="rb-armor" x1="0.1" y1="0" x2="0.7" y2="1">
            <stop offset="0" stopColor="#8d919b" />
            <stop offset="0.28" stopColor="#4a4d55" />
            <stop offset="0.7" stopColor="#25262b" />
            <stop offset="1" stopColor="#141518" />
          </linearGradient>
          <linearGradient id="rb-face" x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#b3b7c0" />
            <stop offset="0.4" stopColor="#6a6d76" />
            <stop offset="1" stopColor="#2a2b30" />
          </linearGradient>
          <linearGradient id="rb-dark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2c2e34" />
            <stop offset="1" stopColor="#0d0d10" />
          </linearGradient>
          <linearGradient id="rb-rim" x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="rb-halo" cx="0.4" cy="0.38" r="0.55">
            <stop offset="0" stopColor="#d6002f" stopOpacity="0.14" />
            <stop offset="1" stopColor="#d6002f" stopOpacity="0" />
          </radialGradient>
          <filter id="rb-glow" x="-60%" y="-300%" width="220%" height="700%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
          <pattern id="rb-hex" width="20" height="17.4" patternUnits="userSpaceOnUse" patternTransform="rotate(8)">
            <path d="M5 0h10l5 8.7L15 17.4H5L0 8.7Z" fill="none" stroke="#000" strokeOpacity="0.5" strokeWidth="0.8" />
          </pattern>
        </defs>

        <ellipse className="rb-halo" cx="320" cy="270" rx="320" ry="300" fill="url(#rb-halo)" />

        {/* shoulders & chest */}
        <g className="rb-body">
          <path d="M110 760C130 650 250 596 380 590 500 585 600 606 640 646V760Z" fill="url(#rb-dark)" />
          <path d="M296 646C334 574 462 548 560 562 612 572 640 610 640 654V760H304C292 716 286 680 296 646Z" fill="url(#rb-armor)" />
          <path d="M296 646C334 574 462 548 560 562 612 572 640 610 640 654V760H304C292 716 286 680 296 646Z" fill="url(#rb-hex)" opacity="0.55" />
          <path d="M296 646C334 574 462 548 560 562" fill="none" stroke="url(#rb-rim)" strokeWidth="1.4" />
          <path d="M326 708C384 678 470 674 560 698" fill="none" stroke="#d6002f" strokeOpacity="0.7" strokeWidth="1.4" />
        </g>

        {/* neck */}
        <g className="rb-neck">
          <path d="M352 424 322 604 470 630 506 440Z" fill="url(#rb-dark)" />
          <path d="M374 444C364 502 358 552 354 604M406 450C402 508 400 558 398 616M438 450C440 514 446 564 452 624" stroke="#000" strokeOpacity="0.7" strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>

        {/* head */}
        <g className="rb-head">
          <path d="M300 108C340 60 430 36 520 66 500 88 470 96 440 92 390 86 340 92 300 108Z" fill="url(#rb-dark)" />
          <path d="M222 284C214 220 240 150 300 108 350 74 420 56 470 74 520 92 548 150 546 220 544 300 520 372 470 414L420 446 330 436C290 410 246 350 222 284Z" fill="url(#rb-armor)" />
          <path d="M222 284C214 220 240 150 300 108 350 74 420 56 470 74" fill="none" stroke="url(#rb-rim)" strokeWidth="1.6" />
          <path d="M404 120C452 130 496 164 506 226 514 276 496 332 462 372L420 334C432 292 426 220 404 120Z" fill="#000" opacity="0.28" />
          <path d="M222 284C240 262 296 250 346 262L430 330C420 380 380 424 330 436 290 410 246 350 222 284Z" fill="url(#rb-face)" />
          <path d="M222 284C240 262 296 250 346 262" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2" />
          <path d="M262 366 330 438 386 430 350 384Z" fill="url(#rb-dark)" opacity="0.92" />
          <path d="M268 372 332 440" stroke="#d6002f" strokeOpacity="0.75" strokeWidth="1.2" fill="none" />
          <path d="M372 322C420 326 462 348 476 392M380 340C418 346 448 362 458 396M392 358C416 364 436 376 444 400" fill="none" stroke="#fff" strokeOpacity="0.1" strokeWidth="1.2" />
          <circle cx="456" cy="296" r="30" fill="url(#rb-dark)" />
          <circle cx="456" cy="296" r="20" fill="none" stroke="#9a9da6" strokeOpacity="0.35" strokeWidth="1.2" />
          {/* visor */}
          <path d="M226 286 336 260 350 274 240 304Z" fill="#050507" />
          <path className="rb-eye-glow" d="M238 291 330 269 338 276 248 298Z" fill="#ff1f45" filter="url(#rb-glow)" />
          <path className="rb-eye" d="M238 291 330 269 338 276 248 298Z" fill="#ff5470" />
        </g>
      </svg>
    </div>
  );
}
