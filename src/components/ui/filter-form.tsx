"use client";

import type { ReactNode } from "react";

/**
 * List filters (GET form). A dropdown applies itself the moment it changes; the search box applies on Enter. The submit
 * button stays in the form, visually hidden, so Enter works with several fields and the form still works without JS.
 */
export function FilterForm({ children, action }: { children: ReactNode; action: string }) {
  return (
    <form method="get" action={action} className="filters"
      onChange={(e) => { if (e.target instanceof HTMLSelectElement) e.currentTarget.requestSubmit(); }}>
      {children}
      <button className="sr-only" type="submit">Apply filters</button>
    </form>
  );
}
