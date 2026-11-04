"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "./navbar.css";

export const NAV = [
  { href: "/", label: "Home" },
  { href: "/#about", label: "About" },
  { href: "/#divisions", label: "Divisions" },
  { href: "/#team", label: "Team" },
  { href: "/join", label: "Join" },
];

const EXPLORE = [
  { href: "/events", label: "Events" },
  { href: "/teams", label: "Team applications" },
  { href: "/register", label: "Create account" },
  { href: "/insights", label: "Insights" },
  { href: "/research", label: "Research Radar" },
  { href: "/learn", label: "Learning Hub" },
  { href: "/problems", label: "Problem Lab" },
];

const SECTION_IDS = ["top", "about", "divisions", "team"];

type Props = { brand: ReactNode; theme: ReactNode; account: ReactNode; signIn?: ReactNode; apply?: ReactNode };

/**
 * Floating glass navbar: transparent at the top, condenses into a glass pill once scrolled, hides while
 * scrolling down past the first screen and returns on scroll up. A highlight slides under the hovered or
 * current link. The intro reveal is pure CSS (html[data-intro]) so the bar never flashes before hydration.
 */
export function HeaderNav({ brand, theme, account, signIn, apply }: Props) {
  const path = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [tucked, setTucked] = useState(false);
  const [section, setSection] = useState("top");
  const barRef = useRef<HTMLElement>(null);
  const linksRef = useRef<HTMLElement>(null);
  const highlightRef = useRef<HTMLSpanElement>(null);
  const exploreTimer = useRef<number | null>(null);

  const isCurrent = (href: string) => {
    if (path === "/") {
      const id = href === "/" ? "top" : href.startsWith("/#") ? href.slice(2) : null;
      return id !== null && section === id;
    }
    if (href === "/" || href.startsWith("/#")) return false;
    return path === href || path.startsWith(`${href}/`);
  };
  const exploreCurrent = EXPLORE.some((n) => path === n.href || path.startsWith(`${n.href}/`));

  const closeAll = useCallback(() => {
    setMenuOpen(false);
    setExploreOpen(false);
    barRef.current?.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((d) => { d.open = false; });
  }, []);

  // Close everything on navigation.
  useEffect(() => { closeAll(); }, [path, closeAll]);

  // Scroll state: condensed pill after 50px; tuck away while scrolling down past ~90% of the viewport.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 50);
      if (Math.abs(y - last) > 4) {
        setTucked(y > last && y > window.innerHeight * 0.9);
        last = y;
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Outside click and Escape close menus.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || !barRef.current) return;
      if (!barRef.current.contains(t)) { closeAll(); return; }
      if (!t.closest(".ln-navbar-explore")) setExploreOpen(false);
      const clicked = t.closest("details");
      barRef.current.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((d) => { if (d !== clicked) d.open = false; });
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeAll(); };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [closeAll]);

  // Track which homepage section is in view.
  useEffect(() => {
    if (path !== "/") { setSection(""); return; }
    const nodes = SECTION_IDS.map((id) => document.getElementById(id)).filter((n): n is HTMLElement => !!n);
    const observer = new IntersectionObserver((entries) => {
      const hit = entries.filter((en) => en.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (hit) setSection(hit.target.id);
    }, { rootMargin: "-24% 0px -62% 0px", threshold: [0, 0.2, 0.45, 0.7] });
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [path]);

  const moveHighlight = useCallback((el: HTMLElement | null) => {
    const hl = highlightRef.current;
    const box = linksRef.current;
    if (!hl || !box) return;
    if (!el) { hl.style.opacity = "0"; return; }
    const r = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    hl.style.width = `${r.width}px`;
    hl.style.height = `${r.height}px`;
    hl.style.transform = `translate(${r.left - b.left}px, ${r.top - b.top}px)`;
    hl.style.opacity = "1";
  }, []);
  const resetHighlight = useCallback(() => {
    if (linksRef.current?.matches(":hover")) return; // keep it under the pointer while hovering
    moveHighlight(linksRef.current?.querySelector<HTMLElement>("[aria-current], .ln-navbar-explore-trigger.is-current") ?? null);
  }, [moveHighlight]);

  // Re-seat the highlight when the current item changes or the bar resizes (scrolled pill is narrower).
  useEffect(() => {
    const id = requestAnimationFrame(resetHighlight);
    return () => cancelAnimationFrame(id);
  }, [section, path, scrolled, resetHighlight]);
  useEffect(() => {
    const box = linksRef.current;
    if (!box) return;
    const ro = new ResizeObserver(() => resetHighlight());
    ro.observe(box);
    return () => ro.disconnect();
  }, [resetHighlight]);

  const openExplore = () => {
    if (exploreTimer.current !== null) window.clearTimeout(exploreTimer.current);
    setExploreOpen(true);
  };
  const closeExploreSoon = () => {
    if (exploreTimer.current !== null) window.clearTimeout(exploreTimer.current);
    exploreTimer.current = window.setTimeout(() => setExploreOpen(false), 200);
  };
  useEffect(() => () => { if (exploreTimer.current !== null) window.clearTimeout(exploreTimer.current); }, []);

  const cls = ["ln-navbar", scrolled && "ln-navbar-scrolled", tucked && !menuOpen && !exploreOpen && "ln-navbar-tucked", menuOpen && "ln-navbar-menu-open"].filter(Boolean).join(" ");

  return (
    <header ref={barRef} className={cls}>
      <div className="ln-navbar-inner">
        <div className="ln-navbar-left">
          {brand}
          <nav className="ln-navbar-links" ref={linksRef} aria-label="Primary" onMouseLeave={resetHighlight}>
            <span className="ln-navbar-link-highlight" ref={highlightRef} aria-hidden="true" />
            {NAV.map((n) => {
              const current = isCurrent(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className="ln-navbar-link"
                  aria-current={current ? (path === "/" ? "location" : "page") : undefined}
                  onMouseEnter={(e) => moveHighlight(e.currentTarget)}
                  onFocus={(e) => moveHighlight(e.currentTarget)}
                >
                  {n.label}
                </Link>
              );
            })}
            <div
              className={`ln-navbar-explore${exploreOpen ? " is-open" : ""}`}
              onPointerEnter={(e) => { if (e.pointerType !== "touch") openExplore(); }}
              onPointerLeave={(e) => { if (e.pointerType !== "touch") closeExploreSoon(); }}
              onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) closeExploreSoon(); }}
            >
              <button
                type="button"
                className={`ln-navbar-link ln-navbar-explore-trigger${exploreCurrent ? " is-current" : ""}`}
                aria-expanded={exploreOpen}
                aria-controls="ln-explore-menu"
                onMouseEnter={(e) => moveHighlight(e.currentTarget)}
                onFocus={(e) => moveHighlight(e.currentTarget)}
                onClick={() => (exploreOpen ? setExploreOpen(false) : openExplore())}
              >
                Explore
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              </button>
              <div className="ln-navbar-explore-menu" id="ln-explore-menu">
                {EXPLORE.map((n) => (
                  <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(`${n.href}/`) ? "page" : undefined} tabIndex={exploreOpen ? 0 : -1}>
                    {n.label}
                  </Link>
                ))}
              </div>
            </div>
          </nav>
        </div>

        <div className="ln-navbar-right">
          <div className="ln-navbar-desktop-only">{theme}</div>
          {signIn && <div className="ln-navbar-desktop-only">{signIn}</div>}
          {account}
          {apply && <div className="ln-navbar-desktop-only">{apply}</div>}
          <button
            type="button"
            className={`ln-navbar-hamburger${menuOpen ? " open" : ""}`}
            aria-expanded={menuOpen}
            aria-controls="ln-mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span /><span /><span />
          </button>
        </div>

        {menuOpen && (
          <nav className="ln-navbar-mobile-menu" id="ln-mobile-menu" aria-label="Mobile">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="ln-navbar-mobile-link" aria-current={isCurrent(n.href) ? "page" : undefined} onClick={() => setMenuOpen(false)}>
                {n.label}
              </Link>
            ))}
            <span className="ln-navbar-mobile-label">Explore</span>
            {EXPLORE.map((n) => (
              <Link key={n.href} href={n.href} className="ln-navbar-mobile-link" aria-current={path === n.href ? "page" : undefined} onClick={() => setMenuOpen(false)}>
                {n.label}
              </Link>
            ))}
            <div className="ln-navbar-mobile-actions">
              {theme}
              {signIn}
              {apply}
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
