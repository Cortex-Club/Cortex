"use client";

import { useEffect, useRef } from "react";
import { LOADER_DONE } from "./loader-event";

/** The media-kit logo cut into its letters (public/brand/loader), with the gap before each letter as a share of the
 *  letter height, so the word is spaced exactly as in the logo while each letter can still animate on its own. */
const LETTERS = [
  { k: "c", w: 219, gap: 0 },
  { k: "o", w: 218, gap: 0.13 },
  { k: "r", w: 218, gap: 0.212 },
  { k: "t", w: 218, gap: 0.162 },
  { k: "e", w: 201, gap: 0.17 },
  { k: "x", w: 218, gap: 0.187 },
];
const Letter = ({ k, w }: { k: string; w: number }) => (
  <>
    <img className="on-dark" src={`/brand/loader/on-dark-${k}.webp`} alt="" width={w} height={240} />
    <img className="on-light" src={`/brand/loader/on-light-${k}.webp`} alt="" width={w} height={240} />
  </>
);

/**
 * Opening sequence (~2.3s): on every full load of the homepage, elsewhere once per visit (never on in-site navigation). Hidden on the server; the inline bootstrap in the root layout
 * sets html[data-loader="1"] before first paint when it should play. A counter runs to 100 while the
 * labyrinth C opens like an iris, the rest of the wordmark rises, the tagline arrives, then the panel
 * splits and the page underneath takes over. Any key or click skips it.
 */
export function Loader() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    // The page underneath starts its entrance as the panels split, not after they finish, so the hand-off overlaps.
    let announced = false;
    const announce = () => { if (!announced) { announced = true; window.dispatchEvent(new Event(LOADER_DONE)); } };
    const done = () => { html.removeAttribute("data-loader"); announce(); };
    try { sessionStorage.setItem("cortex-v2-loader", "1"); } catch {}
    if (html.dataset.loader !== "1") { window.dispatchEvent(new Event(LOADER_DONE)); return; }

    // GSAP is fetched only when the sequence plays (once a session), not shipped with every page.
    let cleanup = () => {};
    let cancelled = false;
    import("../motion/gsap").then(async ({ gsap }) => {
      if (cancelled || !root.current) return;
      // Start only once the logo letters are decoded, so the iris never opens on an empty space on a slow first
      // visit; give up waiting after 1.5s and play anyway.
      // Wait only for the current theme's letters; the other set is display:none.
      const imgs = Array.from(root.current.querySelectorAll("img")).filter((i) => i.offsetParent !== null);
      await Promise.race([Promise.all(imgs.map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]);
      if (cancelled || !root.current) return;
      const skip = () => tl.progress(1);
      const q = gsap.utils.selector(root);
      const count = { v: 0 };
      const out = q(".ld-count")[0] as HTMLElement;
      let tl!: gsap.core.Timeline;
      const ctx = gsap.context(() => {
        tl = gsap.timeline({ defaults: { ease: "expo.out" }, onComplete: done });
        // Same choreography as before at about two thirds of the length (3.4s -> 2.3s).
        tl.to(count, { v: 100, duration: 1.35, ease: "power2.inOut", onUpdate: () => { out.textContent = String(Math.round(count.v)).padStart(3, "0"); } }, 0)
          .to(q(".ld-bar i"), { scaleX: 1, duration: 1.35, ease: "power2.inOut" }, 0)
          .fromTo(q(".ld-c"), { clipPath: "circle(0% at 50% 50%)", rotate: -40 }, { clipPath: "circle(75% at 50% 50%)", rotate: 0, duration: 0.9 }, 0.08)
          .fromTo(q(".ld-rest span"), { y: 0, yPercent: 110 }, { y: 0, yPercent: 0, duration: 0.75, stagger: 0.045 }, 0.3)
          .fromTo(q(".ld-tag span"), { y: 0, yPercent: 110, opacity: 0 }, { y: 0, yPercent: 0, opacity: 1, duration: 0.65, stagger: 0.06 }, 0.65)
          .to(q(".ld-meta"), { opacity: 1, duration: 0.45 }, 0.12)
          .to(q(".ld-inner"), { yPercent: -18, opacity: 0, duration: 0.5, ease: "power3.in" }, 1.45)
          .to(q(".ld-top"), { yPercent: -100, duration: 0.75, ease: "expo.inOut" }, 1.6)
          .to(q(".ld-bottom"), { yPercent: 100, duration: 0.75, ease: "expo.inOut" }, 1.6)
          .call(announce, undefined, 1.75);
      }, root);
      window.addEventListener("keydown", skip, { once: true });
      root.current.addEventListener("click", skip, { once: true });
      cleanup = () => { window.removeEventListener("keydown", skip); ctx.revert(); };
    }).catch(done); // the chunk failed to load: open the page rather than leave it covered
    return () => { cancelled = true; cleanup(); };
  }, []);

  return (
    <div ref={root} className="loader" role="presentation" aria-hidden="true">
      <div className="ld-top" />
      <div className="ld-bottom" />
      <div className="ld-inner">
        <div className="ld-mark">
          <span className="ld-c"><Letter {...LETTERS[0]} /></span>
          <span className="ld-rest" style={{ marginLeft: `calc(var(--ld-h) * ${LETTERS[1].gap})` }}>
            {LETTERS.slice(1).map((l, i) => <span key={l.k} style={i ? { marginLeft: `calc(var(--ld-h) * ${l.gap})` } : undefined}><Letter {...l} /></span>)}
          </span>
        </div>
        <p className="ld-tag"><span>Beyond</span> <span>the</span> <span className="accent">obvious.</span></p>
      </div>
      <div className="ld-meta ld-meta-l">AI-focused society<br />Dronacharya College of Engineering</div>
      <div className="ld-meta ld-meta-r"><span className="ld-count">000</span></div>
      <div className="ld-bar"><i /></div>
    </div>
  );
}
