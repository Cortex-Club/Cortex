"use client";

import type { ReactNode } from "react";

/**
 * List filters (GET form). A dropdown applies itself the moment it changes; the search box applies on Enter. The submit
 * button stays in the form, visually hidden, so Enter works with several fields and the form still works without JS.
 */
export function FilterForm({ children, action, active = false, showToggle = true }: { children: ReactNode; action: string; active?: boolean; showToggle?: boolean }) {
  const form = <form method="get" action={action} className={`filters${showToggle ? "" : " filters-inline"}`}
    onChange={(e) => { if (e.target instanceof HTMLSelectElement) e.currentTarget.requestSubmit(); }}>
    {children}
    <button className="sr-only" type="submit">Search</button>
  </form>;

  if (!showToggle) return form;
  return (
    <details className="filters-disclosure" open={active} data-active={active ? "true" : undefined}>
      <summary className="filters-toggle" aria-label="Show or hide search and filters" title="Search and filters">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="10.8" cy="10.8" r="6.6" /><path d="m16 16 4.4 4.4" />
        </svg>
        <span className="sr-only">Search and filters</span>
      </summary>
      {form}
    </details>
  );
}
