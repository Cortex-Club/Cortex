"use client";

import type { ReactNode } from "react";

/**
 * List filters (GET form). Dropdown filters apply as soon as they change. The submit button stays in the form,
 * visually hidden, so the form still works without JavaScript.
 */
export function FilterForm({ children, action, active = false, showToggle = true }: { children: ReactNode; action: string; active?: boolean; showToggle?: boolean }) {
  const form = <form method="get" action={action} className={`filters${showToggle ? "" : " filters-inline"}`}
    onChange={(e) => { if (e.target instanceof HTMLSelectElement) e.currentTarget.requestSubmit(); }}>
    {children}
    <button className="sr-only" type="submit">Apply filters</button>
  </form>;

  if (!showToggle) return form;
  return (
    <details className="filters-disclosure" open={active} data-active={active ? "true" : undefined}>
      <summary className="filters-toggle" aria-label="Show or hide filters" title="Filters">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 5h16l-6.2 7.1v5.1l-3.6 1.8v-6.9L4 5Z" />
        </svg>
        <span className="sr-only">Filters</span>
      </summary>
      {form}
    </details>
  );
}
