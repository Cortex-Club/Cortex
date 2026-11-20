import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { initials } from "@/lib/utils";
import { MazeC } from "../brand/logo";

export function Avatar({ name, src, size }: { name: string; src?: string | null; size?: "md" | "lg" | "xl" }) {
  const localMedia = !!src && src.startsWith("/media/");
  return (
    <span className={`avatar ${size ?? ""}`} aria-hidden="true">
      {src ? localMedia ? <Image src={src} alt="" width={size === "xl" ? 256 : 80} height={size === "xl" ? 256 : 80} sizes={size === "xl" ? "128px" : size === "lg" ? "64px" : "44px"} /> : <img src={src} alt="" loading="lazy" /> : initials(name)}
    </span>
  );
}

export function PageHead({ eyebrow, title, children, actions, kind = "default" }: { eyebrow?: string; title: string; children?: ReactNode; actions?: ReactNode; kind?: "default" | "events" | "teams" | "problems" | "learning" | "research" | "insights" }) {
  return (
    <div className={`page-head page-head-${kind}`}>
      <div className="container row between" style={{ alignItems: "end" }}>
        <div className="page-head-copy">
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h1 style={{ marginBottom: children ? 14 : 0 }}>{title}</h1>
          {children && <p>{children}</p>}
        </div>
        <div className="page-head-aside">
          {actions}
          <div className="page-head-mark" aria-hidden="true"><MazeC /><span>FIELD NOTES<br />CORTEX / {kind.toUpperCase()}</span></div>
        </div>
      </div>
    </div>
  );
}

export function Cover({ src, alt = "" }: { src?: string | null; alt?: string }) {
  const localMedia = !!src && src.startsWith("/media/");
  return <div className="cover">{src ? localMedia ? <Image src={src} alt={alt} fill sizes="(max-width: 700px) 100vw, 33vw" /> : <img src={src} alt={alt} loading="lazy" /> : <MazeC className="mono-c" />}</div>;
}

export function DifficultyChip({ level }: { level: string }) {
  return <span className="chip">{level.charAt(0).toUpperCase() + level.slice(1)}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Pagination({ page, pages, base, params }: { page: number; pages: number; base: string; params: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v && sp.set(k, v));
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <nav className="pagination" aria-label="Pagination">
      {page > 1 && <Link href={href(page - 1)} aria-label="Previous page">←</Link>}
      {nums.map((n, i) => (
        <span key={n} style={{ display: "contents" }}>
          {i > 0 && n - nums[i - 1] > 1 && <span>…</span>}
          {n === page ? <span className="cur" aria-current="page">{n}</span> : <Link href={href(n)}>{n}</Link>}
        </span>
      ))}
      {page < pages && <Link href={href(page + 1)} aria-label="Next page">→</Link>}
    </nav>
  );
}

export function FilterForm({ children, action }: { children: ReactNode; action: string }) {
  return (
    <form method="get" action={action} className="filters">
      {children}
      <button className="btn" type="submit">Apply</button>
    </form>
  );
}

export const Arrow = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const fmtDate = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
