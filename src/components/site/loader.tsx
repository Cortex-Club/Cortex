"use client";

import { useEffect, useRef } from "react";
import { MazeC } from "@/components/brand/logo";

export const LOADER_DONE = "cortex:loaded";

/**
 * Opening sequence, once per browser session. Hidden on the server; the inline bootstrap in the root layout
 * sets html[data-loader="1"] before first paint when it should play. A counter runs to 100 while the
 * labyrinth C opens like an iris, the rest of the wordmark rises, the tagline arrives, then the panel
 * splits and the page underneath takes over. Any key or click skips it.
 */
export function Loader() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    const done = () => {
      html.removeAttribute("data-loader");
      try { sessionStorage.setItem("cortex-v2-loader", "1"); } catch {}
      window.dispatchEvent(new Event(LOADER_DONE));
    };
    if (html.dataset.loader !== "1") { window.dispatchEvent(new Event(LOADER_DONE)); return; }

    // GSAP is fetched only when the sequence plays (once a session), not shipped with every page.
    let cleanup = () => {};
    let cancelled = false;
    import("../motion/gsap").then(({ gsap }) => {
      if (cancelled || !root.current) return;
      const skip = () => tl.progress(1);
      const q = gsap.utils.selector(root);
      const count = { v: 0 };
      const out = q(".ld-count")[0] as HTMLElement;
      let tl!: gsap.core.Timeline;
      const ctx = gsap.context(() => {
        tl = gsap.timeline({ defaults: { ease: "expo.out" }, onComplete: done });
        tl.to(count, { v: 100, duration: 2.1, ease: "power2.inOut", onUpdate: () => { out.textContent = String(Math.round(count.v)).padStart(3, "0"); } }, 0)
          .to(q(".ld-bar i"), { scaleX: 1, duration: 2.1, ease: "power2.inOut" }, 0)
          .fromTo(q(".ld-c"), { clipPath: "circle(0% at 50% 50%)", rotate: -40 }, { clipPath: "circle(75% at 50% 50%)", rotate: 0, duration: 1.3 }, 0.15)
          .fromTo(q(".ld-rest span"), { y: 0, yPercent: 110 }, { y: 0, yPercent: 0, duration: 1, stagger: 0.06 }, 0.55)
          .fromTo(q(".ld-tag span"), { y: 0, yPercent: 110, opacity: 0 }, { y: 0, yPercent: 0, opacity: 1, duration: 0.9, stagger: 0.08 }, 1.15)
          .to(q(".ld-meta"), { opacity: 1, duration: 0.6 }, 0.2)
          .to(q(".ld-inner"), { yPercent: -18, opacity: 0, duration: 0.7, ease: "power3.in" }, 2.25)
          .to(q(".ld-top"), { yPercent: -100, duration: 0.95, ease: "expo.inOut" }, 2.45)
          .to(q(".ld-bottom"), { yPercent: 100, duration: 0.95, ease: "expo.inOut" }, 2.45);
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
          <MazeC className="ld-c" />
          <span className="ld-rest">{"ORTEX".split("").map((ch, i) => <span key={i} className={ch === "X" ? "accent" : undefined}>{ch}</span>)}</span>
        </div>
        <p className="ld-tag"><span>Beyond</span> <span>the</span> <span className="accent">obvious.</span></p>
      </div>
      <div className="ld-meta ld-meta-l">AI-focused society<br />Dronacharya College of Engineering</div>
      <div className="ld-meta ld-meta-r"><span className="ld-count">000</span></div>
      <div className="ld-bar"><i /></div>
    </div>
  );
}
