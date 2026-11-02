"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

export const NAV = [
  { href: "/#about", label: "About" },
  { href: "/#divisions", label: "Divisions" },
  { href: "/#team", label: "Team" },
  { href: "/insights", label: "Insights" },
  { href: "/research", label: "Research" },
  { href: "/learn", label: "Learn" },
  { href: "/problems", label: "Problem Lab" },
];

export function HeaderNav({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  return (
    <>
      <nav className={`nav ${open ? "open" : ""}`} id="primary-nav" aria-label="Primary">
        {NAV.map((n) => {
          const base = n.href.startsWith("/#") ? null : n.href;
          const current = base && (path === base || path.startsWith(base + "/"));
          return (
            <Link key={n.href} href={n.href} aria-current={current ? "page" : undefined} onClick={() => setOpen(false)}>
              {n.label}
            </Link>
          );
        })}
      </nav>
      <div className="header-actions">
        {children}
        <button type="button" className="icon-btn menu-btn" aria-expanded={open} aria-controls="primary-nav" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>
    </>
  );
}
