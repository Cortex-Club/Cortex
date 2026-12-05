"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { gsap, useGSAP, reducedMotion } from "../motion/gsap";
import { DivisionLogos } from "./division-logos";

export type ShowcaseDivision = { id: string; slug: string; name: string; tagline: string | null; description: string | null };

const pad = (i: number) => String(i + 1).padStart(2, "0");

const Num = ({ i, className }: { i: number; className: string }) => (
  <span className={className} aria-hidden="true"><span className="o">{pad(i)}</span><span className="f">{pad(i)}</span></span>
);

export function DivisionShowcase({ divisions }: { divisions: ShowcaseDivision[] }) {
  const root = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScrollAt = useRef(0);
  const [active, setActive] = useState<number | null>(null);
  const count = Math.max(divisions.length, 2);
  const clearHoverTimer = () => {
    if (hoverTimer.current !== null) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  };
  const openOrToggle = (index: number) => {
    clearHoverTimer();
    const hoverCapable = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    setActive((current) => hoverCapable ? index : current === index ? null : index);
  };

  useEffect(() => {
    const cancelPendingHover = () => {
      lastScrollAt.current = Date.now();
      clearHoverTimer();
    };
    window.addEventListener("scroll", cancelPendingHover, { passive: true });
    return () => {
      window.removeEventListener("scroll", cancelPendingHover);
      clearHoverTimer();
    };
  }, []);

  useGSAP(() => {
    if (reducedMotion()) return;
    const mm = gsap.matchMedia();
    mm.add("(max-width: 640px)", () => {
      const el = root.current!.querySelector<HTMLElement>(".dsl")!;
      const track = el.querySelector<HTMLElement>(".dsl-track")!;
      const section = el.closest("section") ?? el;
      el.classList.add("is-live");
      const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
      const slide = gsap.to(track, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.6,
          invalidateOnRefresh: true,
          onUpdate: (st) => gsap.set(el.querySelector(".dsl-bar i"), { scaleX: st.progress }),
        },
      });
      gsap.utils.toArray<HTMLElement>(".dsl-panel", el).forEach((panel, i) => {
        const trigger = i === 0
          ? { trigger: section, start: "top 70%", end: "top top", scrub: true }
          : { trigger: panel, containerAnimation: slide, start: "left 75%", end: "left 15%", scrub: true };
        gsap.fromTo(panel.querySelector(".dsl-num .f"), { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", ease: "none", scrollTrigger: trigger });
        gsap.from(panel.querySelectorAll(".dsl-info > *"), { y: 28, opacity: 0, stagger: 0.06, ease: "none", scrollTrigger: trigger });
      });
      return () => el.classList.remove("is-live");
    });
    mm.add("(min-width: 641px)", () => {
      gsap.from(".dck-card", { xPercent: 30, y: 40, rotate: 3, opacity: 0, stagger: 0.12, duration: 1.3, ease: "expo.out",
        scrollTrigger: { trigger: ".dck", start: "top 80%", once: true } });
    });
    return () => mm.revert();
  }, { scope: root });

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(max-width: 640px)").matches) return;
    const durationScale = reducedMotion() ? 0 : 1;
    gsap.utils.toArray<HTMLElement>(".dck-card", el).forEach((card, i) => {
      const selected = i === active;
      const dimmed = active !== null && !selected;
      gsap.set(card, { zIndex: selected ? 10 : i + 1 });
      gsap.to(card, { y: selected ? -18 : 0, scale: selected ? 1.03 : dimmed ? 0.97 : 1, filter: `brightness(${dimmed ? 0.55 : 1})`, duration: 0.8 * durationScale, ease: "expo.out" });
      gsap.to(card.querySelector(".dck-num .f"), { clipPath: selected ? "inset(0% 0 0 0)" : "inset(100% 0 0 0)", duration: 0.9 * durationScale, ease: "expo.inOut" });
      const more = card.querySelector<HTMLElement>(".dck-more")!;
      if (selected) {
        gsap.to(more, { height: "auto", duration: 0.6 * durationScale, ease: "expo.out" });
        gsap.fromTo(more.children, { y: 16, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.07, duration: 0.6 * durationScale, delay: 0.15 * durationScale, ease: "expo.out" });
      } else {
        gsap.to(more, { height: 0, duration: 0.45 * durationScale, ease: "power2.inOut" });
      }
    });
  }, [active]);

  return (
    <div ref={root}>
      <div className="dck" style={{ ["--n" as string]: count }}>
        {divisions.map((d, i) => (
          <article key={d.id} className={`dck-card${active === i ? " on" : ""}`} style={{ ["--i" as string]: i, zIndex: i + 1 }}
            onPointerEnter={(e) => {
              if (e.pointerType === "touch") return;
              clearHoverTimer();
              if (Date.now() - lastScrollAt.current < 250) return;
              hoverTimer.current = setTimeout(() => {
                hoverTimer.current = null;
                setActive(i);
              }, 900);
            }}
            onPointerLeave={(e) => {
              clearHoverTimer();
              if (e.pointerType === "touch" || e.currentTarget.contains(document.activeElement)) return;
              setActive((current) => current === i ? null : current);
            }}
            onFocus={() => { clearHoverTimer(); setActive(i); }}
            onBlur={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null) || e.currentTarget.matches(":hover")) return;
              setActive((current) => current === i ? null : current);
            }}
            onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button")) openOrToggle(i); }}>
            <Num i={i} className="dck-num" />
            <DivisionLogos slug={d.slug} name={d.name} />
            <div className="dck-body">
              {d.tagline && <p className="dck-tag">{d.tagline}</p>}
              <h3 className="dck-name">
                <button type="button" aria-expanded={active === i} onClick={(e) => { e.stopPropagation(); openOrToggle(i); }}>{d.name}</button>
              </h3>
              <div className="dck-more">
                {d.description && <p className="dck-desc">{d.description}</p>}
                <Link href="/members" className="dck-go" tabIndex={active === i ? 0 : -1}>Browse members <ArrowRight size={14} aria-hidden="true" /></Link>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="dsl">
        <div className="dsl-track">
          {divisions.map((d, i) => (
            <article key={d.id} className="dsl-panel">
              <Num i={i} className="dsl-num" />
              <div className="dsl-info">
                {d.tagline && <p className="dsl-tag">{d.tagline}</p>}
                <h3 className="dsl-name">{d.name}</h3>
                {d.description && <p className="dsl-desc">{d.description}</p>}
                <Link href="/members" className="dsl-go">Browse members <ArrowRight size={14} aria-hidden="true" /></Link>
              </div>
            </article>
          ))}
        </div>
        <div className="dsl-bar" aria-hidden="true"><i /></div>
      </div>
    </div>
  );
}
