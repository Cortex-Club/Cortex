import Link from "next/link";
import type { ReactNode } from "react";
import type { StatTile } from "@/server/admin-stats";
import { CountUp } from "./count-up";

/** A status card: icon, title, one line of text and a single action. Replaces plain-text banners. */
export function Notice({ tone = "default", icon, title, children, action, track }: {
  tone?: "default" | "ok" | "warn";
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: { href: string; label: string; primary?: boolean };
  track?: { steps: string[]; at: number }; // a small progress track, e.g. Learner → Applied → Member
}) {
  return (
    <section className={`notice ${tone === "default" ? "" : tone}`} aria-label={title}>
      <span className="notice-icon" aria-hidden="true">{icon}</span>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
        {track && <div className="notice-track">{track.steps.map((s, i) => <span key={s} className={i <= track.at ? "on" : ""}>{i < track.at ? "✓ " : ""}{s}</span>)}</div>}
      </div>
      {action && <Link href={action.href} className={`btn sm ${action.primary ? "primary" : ""}`}>{action.label}</Link>}
    </section>
  );
}

export type Need = { text: string; href: string };

/** What is waiting on this person, as sentences with a link each. Renders nothing when nothing is waiting. */
export function NeedsYou({ items }: { items: Need[] }) {
  if (!items.length) return null;
  return (
    <section className="needs" aria-labelledby="needs-h">
      <h2 id="needs-h" className="needs-h">Needs you</h2>
      <ul>{items.map((n) => <li key={n.href + n.text}><Link href={n.href}><span>{n.text}</span><span className="needs-go" aria-hidden="true">→</span></Link></li>)}</ul>
    </section>
  );
}

/** Key figures as one ruled row; zeros are left out and each number counts up once. */
export function KeyNumbers({ tiles }: { tiles: StatTile[] }) {
  const shown = tiles.filter((t) => t.n > 0);
  if (!shown.length) return null;
  return (
    <dl className="keynums">
      {shown.map((t) => (
        <Link key={t.label} href={t.href} className="keynum"><dd><CountUp n={t.n} /></dd><dt>{t.label}</dt></Link>
      ))}
    </dl>
  );
}

/** The urgent admin counts as "Needs you" sentences. */
export const needsFromTiles = (tiles: StatTile[]): Need[] => tiles.filter((t) => t.urgent && t.n > 0).map((t) => ({ href: t.href, text: URGENT_TEXT[t.label]?.(t.n) ?? `${t.n} ${t.label.toLowerCase()}` }));
const s = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const URGENT_TEXT: Record<string, (n: number) => string> = {
  "Pending applications": (n) => `${s(n, "membership application is", "membership applications are")} waiting for review`,
  "Open reports": (n) => `${s(n, "report needs", "reports need")} moderation`,
  "Challenges awaiting approval": (n) => `${s(n, "Problem Lab challenge is", "Problem Lab challenges are")} waiting for approval`,
  "Failed emails": (n) => `${s(n, "email", "emails")} failed to send`,
};

/** Clickable count tiles; an urgent tile with work waiting is highlighted. */
export function StatTiles({ tiles }: { tiles: StatTile[] }) {
  if (!tiles.length) return null;
  return (
    <div className="tiles">
      {tiles.map((t) => (
        <Link key={t.label} href={t.href} className={`tile ${t.urgent && t.n > 0 ? "hot" : ""}`}>
          <b>{t.n}</b>
          <span>{t.label}</span>
        </Link>
      ))}
    </div>
  );
}

/** A dashboard section: a line on top, a heading row with an optional action on the right. No box. */
export function Panel({ id, title, action, children, className = "" }: { id: string; title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`dash-panel ${className}`} aria-labelledby={id}>
      <div className="dash-panel-head"><h3 id={id}>{title}</h3>{action}</div>
      {children}
    </section>
  );
}

/** Completion ring for the profile card. */
export function Ring({ percent }: { percent: number }) {
  return (
    <span className="ring" style={{ ["--p" as string]: `${percent}%` }} role="img" aria-label={`${percent}% complete`}>
      <b>{percent}%</b>
    </span>
  );
}
