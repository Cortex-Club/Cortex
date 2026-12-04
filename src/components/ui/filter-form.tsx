"use client";

import type { ReactNode } from "react";

/**
 * List filters (GET form). A dropdown applies itself the moment it changes; the search box applies on Enter. The submit
 * button stays in the form, visually hidden, so Enter works with several fields and the form still works without JS.
 */
export function FilterForm({ children, action, active = false }: { children: ReactNode; action: string; active?: boolean }) {
  return (
    <details className="filters-disclosure" open={active}>
      <summary className="filters-toggle">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="10.8" cy="10.8" r="6.6" /><path d="m16 16 4.4 4.4" />
        </svg>
        <span>Search and filters</span>
        {active && <span className="filters-active">Active</span>}
        <svg className="filters-chevron" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 7.5 5 5 5-5" /></svg>
      </summary>
      <form method="get" action={action} className="filters"
        onChange={(e) => { if (e.target instanceof HTMLSelectElement) e.currentTarget.requestSubmit(); }}>
        {children}
        <button className="sr-only" type="submit">Search</button>
      </form>
    </details>
  );
}
