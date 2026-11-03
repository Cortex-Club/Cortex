"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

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

export function HeaderNav({ children, mobileTheme }: { children: ReactNode; mobileTheme?: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const exploreCloseTimer = useRef<number | null>(null);
  const [activeSection, setActiveSection] = useState("top");
  const cancelExploreClose = () => {
    if (exploreCloseTimer.current !== null) {
      window.clearTimeout(exploreCloseTimer.current);
      exploreCloseTimer.current = null;
    }
  };
  const openExplore = () => {
    cancelExploreClose();
    setExploreOpen(true);
  };
  const scheduleExploreClose = () => {
    cancelExploreClose();
    exploreCloseTimer.current = window.setTimeout(() => {
      setExploreOpen(false);
      exploreCloseTimer.current = null;
    }, 240);
  };
  const closeExplore = () => {
    cancelExploreClose();
    setExploreOpen(false);
  };
  useEffect(() => {
    setOpen(false);
    setExploreOpen(false);
    if (exploreCloseTimer.current !== null) window.clearTimeout(exploreCloseTimer.current);
    exploreCloseTimer.current = null;
    document.querySelectorAll<HTMLDetailsElement>(".site-header details[open]").forEach((menu) => { menu.open = false; });
  }, [path]);
  useEffect(() => () => {
    if (exploreCloseTimer.current !== null) window.clearTimeout(exploreCloseTimer.current);
  }, []);
  useEffect(() => {
    if (!open) return;
    const body = document.body;
    const root = document.documentElement;
    const scrollY = window.scrollY;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      paddingTop: body.style.paddingTop,
      rootOverflow: root.style.overflow,
    };
    root.classList.add("mobile-nav-locked");
    root.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    body.style.paddingTop = previous.paddingTop ? `calc(var(--header-h) + ${previous.paddingTop})` : "var(--header-h)";
    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.left = previous.left;
      body.style.right = previous.right;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      body.style.paddingTop = previous.paddingTop;
      root.style.overflow = previous.rootOverflow;
      root.classList.remove("mobile-nav-locked");
      window.scrollTo(0, scrollY);
    };
  }, [open]);
  useEffect(() => {
    const closeMenus = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const clickedMenu = target.closest(".site-header details");
      if (!target.closest(".site-header")) setOpen(false);
      if (!target.closest(".nav-more")) {
        if (exploreCloseTimer.current !== null) window.clearTimeout(exploreCloseTimer.current);
        exploreCloseTimer.current = null;
        setExploreOpen(false);
      }
      if (clickedMenu && target.closest("summary")) {
        document.querySelectorAll<HTMLDetailsElement>(".site-header details[open]").forEach((menu) => { if (menu !== clickedMenu) menu.open = false; });
        return;
      }
      if (target.closest(".site-header a, .site-header button") || !clickedMenu) {
        document.querySelectorAll<HTMLDetailsElement>(".site-header details[open]").forEach((menu) => { menu.open = false; });
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      if (exploreCloseTimer.current !== null) window.clearTimeout(exploreCloseTimer.current);
      exploreCloseTimer.current = null;
      setExploreOpen(false);
      document.querySelectorAll<HTMLDetailsElement>(".site-header details[open]").forEach((menu) => { menu.open = false; });
    };
    document.addEventListener("click", closeMenus);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeMenus);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);
  useEffect(() => {
    if (path !== "/") {
      setActiveSection("");
      return;
    }
    const ids = ["top", "about", "divisions", "team"];
    const nodes = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const observer = new IntersectionObserver((entries) => {
      const current = entries.filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (current) setActiveSection(current.target.id);
    }, { rootMargin: "-24% 0px -62% 0px", threshold: [0, .2, .45, .7] });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [path]);
  return (
    <div className={`header-nav ${open ? "nav-is-open" : ""}`}>
      <button
        type="button"
        className="nav-backdrop"
        aria-label="Close navigation menu"
        aria-hidden={!open}
        tabIndex={open ? 0 : -1}
        onClick={() => { setOpen(false); closeExplore(); }}
      />
      <nav className={`nav ${open ? "open" : ""}`} id="primary-nav" aria-label="Primary">
        <div className="nav-utility">
          {children}
        </div>
        <div className="nav-primary">
          {NAV.map((n) => {
            const base = n.href.startsWith("/#") ? null : n.href;
            const sectionId = n.href === "/" ? "top" : n.href.startsWith("/#") ? n.href.slice(2) : null;
            const current = path === "/"
              ? sectionId ? activeSection === sectionId : false
              : base ? (base === "/" ? path === "/" : path === base || path.startsWith(base + "/")) : false;
            return (
              <Link key={n.href} href={n.href} aria-current={current ? (path === "/" ? "location" : "page") : undefined} onClick={() => { setOpen(false); closeExplore(); }}>
                {n.label}
              </Link>
            );
          })}
          <div
            className={`nav-more ${exploreOpen ? "is-open" : ""}`}
            onPointerEnter={(event) => { if (event.pointerType !== "touch") openExplore(); }}
            onPointerLeave={(event) => {
              if (event.pointerType === "touch") return;
              scheduleExploreClose();
            }}
            onFocusCapture={() => { if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) openExplore(); }}
            onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleExploreClose(); }}
          >
            <button
              type="button"
              className="nav-more-trigger"
              aria-expanded={exploreOpen}
              aria-controls="nav-explore-menu"
              onClick={() => {
                if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) openExplore();
                else exploreOpen ? closeExplore() : openExplore();
              }}
            >Explore</button>
            <div className="nav-more-menu" id="nav-explore-menu" aria-label="Explore links">
              {EXPLORE.map((n) => <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(`${n.href}/`) ? "page" : undefined} onClick={() => { setOpen(false); closeExplore(); }}>{n.label}</Link>)}
            </div>
          </div>
        </div>
      </nav>
      <div className="header-actions">
        {mobileTheme && <div className="mobile-theme-toggle">{mobileTheme}</div>}
        <button type="button" className="icon-btn menu-btn" aria-expanded={open} aria-controls="primary-nav" aria-label={open ? "Close menu" : "Open menu"} onClick={() => { if (open) { setOpen(false); closeExplore(); } else setOpen(true); }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>
    </div>
  );
}
