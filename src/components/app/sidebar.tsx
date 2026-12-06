"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  Article, Bell, Buildings, CalendarBlank, ClipboardText, ClockCounterClockwise, Compass, Database, EnvelopeSimple, Flag, Flask, GearSix,
  House, IdentificationBadge, IdentificationCard, Image, LinkSimple, ListChecks, LockKey, Megaphone, Path, ShieldCheck, Sliders, SquaresFour,
  Tag, UserCircle, Users, UsersThree, type Icon,
} from "@phosphor-icons/react";

// One small outline icon per page, matched on the start of the link (so /members/<slug> gets the profile icon).
const ICONS: [string, Icon][] = [
  ["/dashboard/articles", Article], ["/dashboard/teams", UsersThree], ["/members/", IdentificationCard],
  ["/dashboard/settings/profile", UserCircle], ["/dashboard/settings/account", ShieldCheck], ["/dashboard/settings/notifications", Bell],
  ["/dashboard/settings/privacy", LockKey], ["/dashboard/settings/connections", LinkSimple], ["/dashboard/settings/data", Database],
  ["/lead", Compass], ["/admin/applications", ClipboardText], ["/admin/join-form", ListChecks], ["/admin/users", Users], ["/admin/events", CalendarBlank],
  ["/admin/moderation", Flag], ["/admin/taxonomy", Tag], ["/admin/research", Flask], ["/learn/manage", Path],
  ["/admin/teams", UsersThree], ["/admin/website", House], ["/admin/chapters", Buildings], ["/admin/leadership", IdentificationBadge],
  ["/admin/announcements", Megaphone], ["/admin/media", Image], ["/admin/settings", Sliders], ["/admin/emails", EnvelopeSimple],
  ["/admin/audit", ClockCounterClockwise], ["/admin", GearSix], ["/dashboard", SquaresFour],
];
const iconFor = (href: string, inAdmin: boolean) => (href === "/admin" && inAdmin ? SquaresFour : ICONS.find(([p]) => href === p || href.startsWith(p))?.[1]);

export type NavItem = { group: string } | { href: string; label: string; count?: number };

/** Links with small outline icons, grouped under captions in a rounded panel; the current page gets a soft highlight. */
export function Sidebar({ items, label }: { items: NavItem[]; label: string }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  const inAdmin = path.startsWith("/admin");
  // On phones the sidebar is a sideways strip: keep the current page's link in view.
  useEffect(() => { nav.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" }); }, [path]);
  return (
    <nav ref={nav} className="app-nav" aria-label={label}>
      {items.map((it) =>
        "group" in it ? (
          <span key={it.group} className="grp">{it.group}</span>
        ) : (
          <Link key={it.href} href={it.href} aria-current={path === it.href ? "page" : undefined}>
            <span className="lbl">{(() => { const I = iconFor(it.href, inAdmin); return I ? <I className="ico" size={17} aria-hidden /> : null; })()}<span>{it.label}</span></span>
            {it.count ? <span className="count">{it.count}</span> : null}
          </Link>
        ),
      )}
    </nav>
  );
}
