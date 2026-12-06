"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Article, Bell, Buildings, CalendarBlank, ClipboardText, ClockCounterClockwise, Compass, Database, DotsThreeCircle, EnvelopeSimple, Flag, Flask, GearSix,
  House, IdentificationBadge, IdentificationCard, Image, LinkSimple, ListChecks, LockKey, Megaphone, Path, ShieldCheck, Sliders, SquaresFour,
  Tag, UserCircle, UserGear, Users, UsersThree, X, type Icon,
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
  ["/admin/audit", ClockCounterClockwise], ["/admin", GearSix], ["/dashboard/settings", UserGear], ["/dashboard", SquaresFour],
];
const iconFor = (href: string, inAdmin: boolean) => (href === "/admin" && inAdmin ? SquaresFour : ICONS.find(([p]) => href === p || href.startsWith(p))?.[1]);

export type NavItem = { group: string } | { href: string; label: string; count?: number };

/** Links with small outline icons, grouped under captions in a rounded panel; the current page gets a soft highlight.
 * On phones the panel is replaced by a tab bar at the bottom of the screen: the pages named in `tabs` (href -> short
 * label) plus "More", which opens the remaining pages as a sheet. */
export function Sidebar({ items, label, tabs = {} }: { items: NavItem[]; label: string; tabs?: Record<string, string> }) {
  const path = usePathname();
  const inAdmin = path.startsWith("/admin");
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden"; // the page behind the sheet stays put
    return () => { window.removeEventListener("keydown", onKey); document.documentElement.style.overflow = ""; };
  }, [open]);
  const links = items.filter((it): it is Extract<NavItem, { href: string }> => !("group" in it));
  const root = links[0]?.href; // "/dashboard" or "/admin": its tab is lit only on that exact page
  const tabLinks = links.filter((l) => l.href in tabs);
  const under = (h: string) => tabLinks.some((t) => h === t.href || (t.href !== root && h.startsWith(`${t.href}/`)));
  const active = tabLinks.filter((t) => path === t.href || (t.href !== root && path.startsWith(`${t.href}/`))).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  // "More" lists every page that has no tab (and is not inside one), keeping the group captions that still have links.
  const kept = items.filter((it) => "group" in it || !under(it.href));
  const more = kept.filter((it, i) => !("group" in it) || (kept[i + 1] && !("group" in kept[i + 1])));
  const row = (it: Extract<NavItem, { href: string }>) => {
    const I = iconFor(it.href, inAdmin);
    return (
      <Link key={it.href} href={it.href} aria-current={path === it.href ? "page" : undefined}>
        <span className="lbl">{I && <I className="ico" size={17} aria-hidden />}<span>{it.label}</span></span>
        {it.count ? <span className="count">{it.count}</span> : null}
      </Link>
    );
  };
  return (
    <>
      <nav className="app-nav" aria-label={label}>
        {items.map((it) => ("group" in it ? <span key={it.group} className="grp">{it.group}</span> : row(it)))}
      </nav>
      <nav className="app-tabs" aria-label={label}>
        {tabLinks.map((t) => {
          const I = iconFor(t.href, inAdmin), on = t.href === active && !open;
          return (
            <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}>
              {I && <I size={22} weight={on ? "fill" : "regular"} aria-hidden />}<span>{tabs[t.href]}</span>
              {t.count ? <i className="count">{t.count}</i> : null}
            </Link>
          );
        })}
        {more.length > 0 && (
          <button type="button" aria-expanded={open} aria-controls="app-more" data-on={open || !active || undefined} onClick={() => setOpen((v) => !v)}>
            <DotsThreeCircle size={22} weight={open || !active ? "fill" : "regular"} aria-hidden /><span>More</span>
          </button>
        )}
      </nav>
      {open && <button type="button" className="app-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setOpen(false)} />}
      {open && (
        <nav id="app-more" className="app-nav app-more" aria-label={`${label}: more`}>
          <div className="app-nav-title"><b>{label}</b><button type="button" onClick={() => setOpen(false)} aria-label="Close menu"><X size={16} weight="bold" aria-hidden /></button></div>
          {more.map((it) => ("group" in it ? <span key={it.group} className="grp">{it.group}</span> : row(it)))}
        </nav>
      )}
    </>
  );
}
