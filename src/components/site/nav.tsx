"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { CaretDown, List, X } from "@phosphor-icons/react";

const PRIMARY = [
  { href: "/#about", label: "About" },
  { href: "/events", label: "Events" },
  { href: "/team", label: "Team" },
];
export const EXPLORE = [
  { href: "/insights", label: "Insights", note: "Writing from members" },
  { href: "/research", label: "Research Radar", note: "Curated papers and write-ups" },
  { href: "/learn", label: "Learning Hub", note: "Structured roadmaps" },
  { href: "/problems", label: "Problem Lab", note: "Challenges worth solving" },
  { href: "/teams", label: "Teams", note: "Find people to build with" },
  { href: "/members", label: "Members", note: "The member directory" },
];
const EASE = [0.16, 1, 0.3, 1] as const;

export function Nav({ brand, account, theme, cta }: { brand: ReactNode; account: ReactNode; theme: ReactNode; cta: ReactNode }) {
  const path = usePathname();
  const reduce = useReducedMotion();
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [explore, setExplore] = useState(false);
  const { scrollY } = useScroll();
  // Public pages: the floating bar (hides on scroll down, turns to glass). Admin, Dashboard and Settings: a fixed
  // full-width bar that never moves, so it stays lined up with the sidebar under it.
  const app = /^\/(admin|dashboard)(\/|$)/.test(path);

  useMotionValueEvent(scrollY, "change", (y) => {
    if (app) return;
    const prev = scrollY.getPrevious() ?? 0;
    setScrolled(y > 24);
    setHidden(y > 220 && y > prev && !menu);
  });
  useEffect(() => { setMenu(false); setExplore(false); }, [path]);
  // The account menu is a <details>: it stays open across client navigation unless closed.
  // Close it when a link inside it is clicked, on a click outside it, and on Escape.
  useEffect(() => {
    const close = (keep?: EventTarget | null) => document.querySelectorAll<HTMLDetailsElement>(".site-header details[open]").forEach((d) => {
      if (!(keep instanceof Node && d.contains(keep) && !(keep instanceof Element && keep.closest("a")))) d.open = false;
    });
    const onClick = (e: MouseEvent) => close(e.target);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey); };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("menu-open", menu);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(false); setExplore(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  const current = (href: string) => !href.includes("#") && (path === href || path.startsWith(`${href}/`));
  const exploreCurrent = EXPLORE.some((n) => current(n.href));

  return (
    <>
      <motion.header
        className="site-header"
        style={{ viewTransitionName: "site-header" }} // stays still while the page under it fades
        data-scrolled={(!app && scrolled) || undefined}
        data-fixed={app || undefined}
        animate={{ y: !app && hidden ? -110 : 0 }}
        transition={{ duration: reduce ? 0 : 0.5, ease: EASE }}
      >
        <div className="nav-bar">
          <div className="nav-brand">{brand}</div>
          <nav className="nav-links" aria-label="Primary">
            {PRIMARY.map((n) => <Link key={n.href} href={n.href} aria-current={current(n.href) ? "page" : undefined}>{n.label}</Link>)}
            <div className="nav-explore" onMouseEnter={() => setExplore(true)} onMouseLeave={() => setExplore(false)}>
              <button type="button" aria-expanded={explore} aria-controls="nav-explore-panel" data-current={exploreCurrent || undefined} onClick={() => setExplore((v) => !v)}>
                Explore <CaretDown size={12} weight="bold" />
              </button>
              <AnimatePresence>
                {explore && (
                  <motion.div
                    id="nav-explore-panel"
                    className="nav-explore-panel"
                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.28, ease: EASE }}
                  >
                    {EXPLORE.map((n) => (
                      <Link key={n.href} href={n.href} aria-current={current(n.href) ? "page" : undefined}>
                        <b>{n.label}</b><span>{n.note}</span>
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <Link href="/join" aria-current={current("/join") ? "page" : undefined}>Join</Link>
          </nav>
          <div className="nav-actions">
            {theme}
            {account}
            <span className="nav-cta">{cta}</span>
            <button type="button" className="icon-btn nav-burger" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} aria-controls="mobile-menu" onClick={() => setMenu((v) => !v)}>
              {menu ? <X size={18} /> : <List size={18} />}
            </button>
          </div>
        </div>
      </motion.header>

      <AnimatePresence>
        {menu && (
          <motion.div
            id="mobile-menu"
            className="mobile-menu"
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            animate={{ clipPath: "inset(0 0 0% 0)" }}
            exit={{ clipPath: "inset(0 0 100% 0)" }}
            transition={{ duration: reduce ? 0 : 0.7, ease: [0.76, 0, 0.24, 1] }}
          >
            <nav aria-label="Mobile">
              {[{ href: "/", label: "Home" }, ...PRIMARY, ...EXPLORE, { href: "/join", label: "Join" }].map((n, i) => (
                <motion.div key={n.href} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: reduce ? 0 : 0.18 + i * 0.035, duration: 0.6, ease: EASE }}>
                  <Link href={n.href} onClick={() => setMenu(false)} aria-current={current(n.href) ? "page" : undefined}>{n.label}</Link>
                </motion.div>
              ))}
            </nav>
            <div className="mobile-menu-foot">{cta}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
