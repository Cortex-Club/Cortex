"use client";

import * as React from "react";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";

/*
 * Adapted from the shadcn-style CoverflowCarousel for v2:
 * - colours use v2 tokens (bg-bg-2, text-fg, text-muted, ring-accent) instead of shadcn's;
 * - Phosphor icons instead of lucide (one icon family per project);
 * - `autoRotate` drifts the ring slowly, pausing on hover, focus, drag, off-screen, hidden tab and reduced motion;
 * - `intro` plays once when first scrolled into view: the cards turn as a flat clock-face circle, then slide out into the coverflow row;
 * - `onSelectedChange` lets the parent render its own caption, and `label` on a slide overlays a name on the card.
 */

const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const useIsoLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

export interface CoverflowSlide {
  src: string;
  alt: string;
  title?: string;
  subtitle?: string;
  /** Short name overlaid on the card itself. */
  label?: string;
  meta?: { label: string; value: string }[];
}

export interface CoverflowCarouselProps {
  slides: CoverflowSlide[];
  /** Degrees the first neighbour tilts. */
  rotate?: number;
  /** How far the first neighbour recedes, as a fraction of card width. */
  depth?: number;
  /** Viewer distance as a multiple of card width; smaller is a wider lens. */
  perspective?: number;
  /** Exponent on distance. Below 1 the rake eases off as cards travel out. */
  falloff?: number;
  /** Opacity lost per step from the centre. */
  fade?: number;
  /** Any CSS length. Everything else is derived from it, so the rake scales. */
  cardWidth?: string;
  /** Space between cards, as a fraction of card width. */
  gap?: number;
  loop?: boolean;
  /** Continuous drift in cards per second (0 = off). Only with `loop`. */
  autoRotate?: number;
  /** Turn as a clock-face circle, then slide out into the row, the first time the carousel is on screen. */
  intro?: boolean;
  showCaption?: boolean;
  showPagination?: boolean;
  showNavigation?: boolean;
  onSelectedChange?: (index: number) => void;
  /** Names the carousel for assistive tech. */
  label?: string;
  className?: string;
  cardClassName?: string;
}

export function CoverflowCarousel({
  slides,
  rotate = 44,
  depth = 0.6,
  perspective = 3,
  falloff = 0.56,
  fade = 0.1,
  cardWidth = "clamp(148px, 22vw, 260px)",
  gap = 0.05,
  loop = true,
  autoRotate = 0,
  intro = false,
  showCaption = false,
  showPagination = false,
  showNavigation = false,
  onSelectedChange,
  label = "Cover carousel",
  className,
  cardClassName,
}: CoverflowCarouselProps) {
  const count = slides.length;

  const rootRef = React.useRef<HTMLDivElement>(null);
  const frameRef = React.useRef<HTMLDivElement>(null);
  const cardRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  /** Fractional card index at the centre. The single source of truth. */
  const posRef = React.useRef(0);
  /** Where the current settle is headed, so a keypress mid-flight isn't swallowed. */
  const targetRef = React.useRef(0);
  const widthRef = React.useRef(0);
  const rafRef = React.useRef<number | null>(null);
  const dragRef = React.useRef<{ id: number; x: number; pos: number; v: number; t: number } | null>(null);
  /** Reasons the drift is paused (hover, focus, drag, offscreen, settling). */
  const holdRef = React.useRef(new Set<string>());
  /** Intro progress, 0 = round ring, 1 = coverflow row (also the value when there is no intro). */
  const introRef = React.useRef(intro ? 0 : 1);

  const [selected, setSelected] = React.useState(0);
  const selectedRef = React.useRef(0);
  const select = React.useCallback((i: number) => {
    if (i === selectedRef.current) return;
    selectedRef.current = i;
    setSelected(i);
  }, []);
  React.useEffect(() => { onSelectedChange?.(selected); }, [selected, onSelectedChange]);

  /** Nearest whole card, folded back into 0..count-1. */
  const indexAt = React.useCallback((pos: number) => ((Math.round(pos) % count) + count) % count, [count]);

  // Paint straight to the DOM; per-frame values never go through React state.
  const paint = React.useCallback(() => {
    const width = widthRef.current;
    if (!width) return;
    const pitch = width * (1 + gap);
    const pos = posRef.current;

    cardRefs.current.forEach((card, index) => {
      if (!card) return;
      // Fold the distance into the shorter way round the ring: the whole looping mechanism, no cloned nodes.
      let offset = index - pos;
      if (loop) {
        offset = ((offset % count) + count) % count;
        if (offset > count / 2) offset -= count;
      }
      const distance = Math.abs(offset);
      const ramp = Math.pow(distance, falloff);
      // Capped short of edge-on so a far card never turns its back.
      const tilt = Math.min(rotate * ramp, 82) * Math.sign(offset);
      // A card teleports across the ring at half a turn out, so it must be invisible by then.
      const edge = loop ? Math.min(1, Math.max(0, count / 2 - distance)) : 1;
      let x = offset * pitch, z = -depth * width * ramp, rot = -tilt;
      let opacity = Math.max(0, 1 - fade * distance) * edge;
      const t = introRef.current;
      if (t < 1) {
        // Clock face: small upright cards on a flat circle (first card at 12 o'clock) turn one full lap
        // that slows to a stop, then over the second half slide out into the row.
        // ponytail: sized for ~8 cards so the circle fits the frame's padding; many more cards will clip.
        const spin = -2 * Math.PI * Math.pow(1 - t, 3);
        const a = (offset / count) * 2 * Math.PI + spin;
        const s = 0.34;
        const r = (count * s * width * 1.15) / (2 * Math.PI);
        const m = t < 0.45 ? 0 : ((t - 0.45) / 0.55) ** 2 * (3 - 2 * ((t - 0.45) / 0.55));
        const cx = r * Math.sin(a), cy = -r * Math.cos(a);
        x = cx + (x - cx) * m;
        z *= m;
        rot *= m;
        opacity = 1 + (opacity - 1) * m;
        card.style.transform = `translateX(calc(-50% + ${x}px)) translateY(${cy * (1 - m)}px) translateZ(${z}px) rotateY(${rot}deg) scale(${s + (1 - s) * m})`;
      } else {
        card.style.transform = `translateX(calc(-50% + ${x}px)) translateZ(${z}px) rotateY(${rot}deg)`;
      }
      card.style.opacity = String(opacity);
      card.style.zIndex = String(100 - Math.round(distance));
    });
  }, [count, depth, fade, falloff, gap, loop, rotate]);

  const settle = React.useCallback((target: number) => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    holdRef.current.add("settle");
    targetRef.current = target;
    select(indexAt(target));
    const step = () => {
      const remaining = target - posRef.current;
      if (Math.abs(remaining) < 0.0004) {
        posRef.current = target;
        paint();
        rafRef.current = null;
        holdRef.current.delete("settle");
        return;
      }
      // ponytail: exponential ease-out, not a spring. Swap in a spring only if the settle needs overshoot.
      posRef.current += remaining * 0.16;
      paint();
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, [indexAt, paint, select]);

  const clamp = React.useCallback((pos: number) => (loop ? pos : Math.max(0, Math.min(count - 1, pos))), [count, loop]);

  const goTo = React.useCallback((index: number) => {
    const target = loop ? index + Math.round((targetRef.current - index) / count) * count : index;
    settle(clamp(target));
  }, [clamp, count, loop, settle]);

  const nudge = React.useCallback((by: number) => settle(clamp(Math.round(targetRef.current) + by)), [clamp, settle]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (rafRef.current !== null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; holdRef.current.delete("settle"); }
    holdRef.current.add("drag");
    event.currentTarget.setPointerCapture(event.pointerId);
    targetRef.current = posRef.current;
    dragRef.current = { id: event.pointerId, x: event.clientX, pos: posRef.current, v: 0, t: performance.now() };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const pitch = widthRef.current * (1 + gap);
    if (!pitch) return;
    const now = performance.now();
    const previous = posRef.current;
    posRef.current = clamp(drag.pos - (event.clientX - drag.x) / pitch);
    drag.v = ((posRef.current - previous) / Math.max(now - drag.t, 1)) * 1000; // cards per second, for the throw
    drag.t = now;
    select(indexAt(posRef.current));
    paint();
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    holdRef.current.delete("drag");
    const carried = Math.max(-2, Math.min(2, drag.v * 0.18)); // a flick carries, never more than two cards
    settle(clamp(Math.round(posRef.current + carried)));
  };

  // Card width drives pitch, depth and perspective, so it's the only thing measured.
  useIsoLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => {
      const card = cardRefs.current[0];
      if (!card) return;
      widthRef.current = card.offsetWidth;
      paint();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [paint]);

  // Slow continuous drift. Runs only while nothing holds it and the carousel is on screen.
  React.useEffect(() => {
    if (!autoRotate || !loop || count < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const holds = holdRef.current;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) holds.delete("offscreen"); else holds.add("offscreen"); });
    if (rootRef.current) io.observe(rootRef.current);
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (holds.size === 0 && !document.hidden) {
        posRef.current += autoRotate * dt;
        targetRef.current = posRef.current;
        select(indexAt(posRef.current));
        paint();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [autoRotate, loop, count, indexAt, paint, select]);

  // Intro: wait until most of the carousel is visible, then run the ring-to-row transition once.
  React.useEffect(() => {
    if (introRef.current >= 1 || !rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { introRef.current = 1; paint(); return; }
    const holds = holdRef.current;
    holds.add("intro");
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        introRef.current = Math.min(1, (now - start) / 2800);
        paint();
        if (introRef.current < 1) raf = requestAnimationFrame(tick);
        else holds.delete("intro");
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(rootRef.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [paint]);

  React.useEffect(() => () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); }, []);

  // Pausing just stops the drift where it is; resuming continues from there. (Settling on leave looked like a
  // snap, and browsers re-fire enter/leave when cards slide under a resting cursor.)
  const hold = (key: string, on: boolean) => () => {
    if (on) holdRef.current.add(key);
    else holdRef.current.delete(key);
  };

  const active = slides[selected];

  return (
    <div
      ref={rootRef}
      className={cn("w-full", className)}
      style={{ ["--cf-card" as string]: cardWidth }}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      onPointerEnter={(e) => e.pointerType === "mouse" && hold("hover", true)()}
      onPointerLeave={(e) => e.pointerType === "mouse" && hold("hover", false)()}
      onFocus={hold("focus", true)}
      onBlur={hold("focus", false)}
    >
      <div className="relative">
        <div
          ref={frameRef}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") { event.preventDefault(); nudge(-1); }
            else if (event.key === "ArrowRight") { event.preventDefault(); nudge(1); }
          }}
          // Vertical padding keeps the drop shadows clear of the overflow clip.
          className="cursor-grab [overflow-x:clip] [overflow-y:visible] rounded-[10px] py-10 outline-none ring-accent focus-visible:ring-2 active:cursor-grabbing"
          style={{ perspective: `calc(var(--cf-card) * ${perspective})`, touchAction: "pan-y" }}
        >
          <div className="relative select-none" style={{ height: "var(--cf-card)", transformStyle: "preserve-3d" }}>
            {slides.map((slide, index) => (
              <div
                key={index}
                ref={(node) => { cardRefs.current[index] = node; }}
                role="group"
                aria-roledescription="slide"
                aria-label={`${index + 1} of ${count}`}
                className={cn("absolute left-1/2 top-0 aspect-square overflow-hidden rounded-[10px] bg-bg-2 shadow-xl will-change-transform", cardClassName)}
                style={{ width: "var(--cf-card)" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={slide.src} alt={slide.alt} draggable={false} loading="lazy" className="h-full w-full select-none object-cover" />
                {slide.label && (
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-4 pt-12 font-display text-lg font-semibold tracking-tight text-white">
                    {slide.label}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {showNavigation && (
          <>
            <button type="button" aria-label="Previous slide" onClick={() => nudge(-1)} className="icon-btn absolute left-3 top-1/2 z-[200] -translate-y-1/2 bg-bg/70 backdrop-blur">
              <CaretLeft size={18} />
            </button>
            <button type="button" aria-label="Next slide" onClick={() => nudge(1)} className="icon-btn absolute right-3 top-1/2 z-[200] -translate-y-1/2 bg-bg/70 backdrop-blur">
              <CaretRight size={18} />
            </button>
          </>
        )}
      </div>

      {showCaption && active?.title && (
        <div key={selected} className="cf-caption mt-2 flex flex-col items-center px-6">
          <p className="text-[15px] font-semibold tracking-tight text-fg">{active.title}</p>
          {active.subtitle && <p className="mt-1 text-[13px] text-muted">{active.subtitle}</p>}
          {active.meta && active.meta.length > 0 && (
            <dl className="mt-10 w-full max-w-[230px] text-[12px]">
              {active.meta.map((row) => (
                <div key={row.label} className="flex justify-between py-[5px]">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className="font-medium text-fg">{row.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {showPagination && (
        <div className="mt-6 flex items-center justify-center gap-2">
          {slides.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Go to slide ${index + 1}`}
              aria-current={index === selected}
              onClick={() => goTo(index)}
              className={cn("size-2 rounded-full bg-fg transition-opacity", index === selected ? "opacity-100" : "opacity-30")}
            />
          ))}
        </div>
      )}
    </div>
  );
}
