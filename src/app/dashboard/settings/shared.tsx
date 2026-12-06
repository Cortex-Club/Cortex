import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { getViewer } from "@/lib/auth";

/** The settings pages, in order. The sidebar and the Settings overview both read this list. */
export const SETTINGS_PAGES = [
  { href: "/dashboard/settings/profile", label: "Profile", desc: "Photo, name, bio, skills and interests", group: "You" },
  { href: "/dashboard/settings/account", label: "Account & security", desc: "Two-factor login and signed-in devices", group: "You" },
  { href: "/dashboard/settings/connections", label: "Connected accounts", desc: "Ways you can sign in", group: "You" },
  { href: "/dashboard/settings/notifications", label: "Notifications", desc: "Which emails you get from CORTEX", group: "Preferences" },
  { href: "/dashboard/settings/privacy", label: "Privacy", desc: "Who can see your contact details", group: "Preferences" },
  { href: "/dashboard/settings/data", label: "Your data", desc: "Download a copy or delete your account", group: "Data" },
] as const;

export async function settingsViewer(path: string) {
  const v = await getViewer();
  if (!v) redirect(`/login?next=${path}`);
  return v;
}

/** Page title. On phones a "Settings" link above it goes back to the overview (the sidebar covers this on desktop). */
export function SettingsHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="set-head">
      <Link href="/dashboard/settings" className="set-back"><CaretLeft size={14} weight="bold" aria-hidden />Settings</Link>
      <h1>{title}</h1>
      {children && <p className="muted">{children}</p>}
    </header>
  );
}

/** One settings row: what it is on the left, the form on the right (stacked on phones). */
export function Section({ id, title, desc, children }: { id: string; title: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <section className="set-row" aria-labelledby={id}>
      <div className="set-row-label">
        <h2 id={id}>{title}</h2>
        {desc && <p className="small muted">{desc}</p>}
      </div>
      <div className="set-row-body">{children}</div>
    </section>
  );
}
