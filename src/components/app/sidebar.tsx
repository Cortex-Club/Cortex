"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export type NavItem = { group: string } | { href: string; label: string; count?: number };

/** Plain text links grouped under small captions; the current page gets an accent bar on its left edge. */
export function Sidebar({ items, label }: { items: NavItem[]; label: string }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  // On phones the sidebar is a sideways strip: keep the current page's link in view.
  useEffect(() => { nav.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [path]);
  return (
    <nav ref={nav} className="app-nav" aria-label={label}>
      {items.map((it) =>
        "group" in it ? (
          <span key={it.group} className="grp">{it.group}</span>
        ) : (
          <Link key={it.href} href={it.href} aria-current={path === it.href ? "page" : undefined}>
            <span>{it.label}</span>
            {it.count ? <span className="count">{it.count}</span> : null}
          </Link>
        ),
      )}
    </nav>
  );
}
