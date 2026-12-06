import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, CaretRight, Database, LinkSimple, LockKey, ShieldCheck, UserCircle } from "@phosphor-icons/react/dist/ssr";
import { SETTINGS_PAGES } from "./shared";

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };

const ICON = { profile: UserCircle, account: ShieldCheck, connections: LinkSimple, notifications: Bell, privacy: LockKey, data: Database } as const;

// Overview of every settings page, grouped. A sign-in-provider result still lands on Connected accounts.
export default async function SettingsIndex({ searchParams }: { searchParams: Promise<{ oauth_error?: string; oauth_linked?: string }> }) {
  const { oauth_error, oauth_linked } = await searchParams;
  if (oauth_error || oauth_linked) redirect(`/dashboard/settings/connections?${new URLSearchParams(oauth_error ? { oauth_error } : { oauth_linked: oauth_linked! })}`);
  const groups = [...new Set(SETTINGS_PAGES.map((p) => p.group))];
  return (
    <div className="dash">
      <header className="set-head"><h1>Settings</h1><p className="muted">Your profile, sign-in, emails and data.</p></header>
      {groups.map((g) => (
        <section key={g} className="set-hub" aria-labelledby={`g-${g}`}>
          <h2 id={`g-${g}`} className="set-hub-h">{g}</h2>
          <ul>
            {SETTINGS_PAGES.filter((p) => p.group === g).map((p) => {
              const I = ICON[p.href.split("/").pop() as keyof typeof ICON];
              return (
                <li key={p.href}>
                  <Link href={p.href}>
                    <span className="set-hub-ico" aria-hidden><I size={20} /></span>
                    <span className="set-hub-txt"><b>{p.label}</b><span>{p.desc}</span></span>
                    <CaretRight className="set-hub-go" size={16} weight="bold" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
