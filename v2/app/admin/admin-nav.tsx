"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { group: string } | { href: string; label: string; count?: number };

export function AdminNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="admin-nav" aria-label="Administration">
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
