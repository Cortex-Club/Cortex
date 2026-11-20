import Link from "next/link";
import type { ReactNode } from "react";
import type { StatTile } from "@/server/admin-stats";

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
