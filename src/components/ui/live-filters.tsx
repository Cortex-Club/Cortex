"use client";

import { useRef, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * A GET filter form that applies itself: text after a short pause in typing, dropdowns the moment they change.
 * Without JavaScript it is still a plain form (Enter submits). While results load the form sets aria-busy.
 */
export function LiveFilters({ action, className, children }: { action: string; className?: string; children: ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const apply = (form: HTMLFormElement) => {
    clearTimeout(timer.current);
    const sp = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v.trim()) sp.set(k, v.trim());
    const qs = sp.toString();
    start(() => router.replace(qs ? `${action}?${qs}` : action, { scroll: false }));
  };

  return (
    <form
      method="get"
      action={action}
      role="search"
      className={className}
      aria-busy={pending}
      onSubmit={(e) => { e.preventDefault(); apply(e.currentTarget); }}
      onInput={(e) => {
        if (!(e.target instanceof HTMLInputElement)) return;
        const form = e.currentTarget;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => apply(form), 250);
      }}
      onChange={(e) => { if (e.target instanceof HTMLSelectElement) apply(e.currentTarget); }}
      onReset={(e) => {
        e.preventDefault(); // a native reset would restore the values the page loaded with, not empty ones
        const form = e.currentTarget;
        for (const el of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input[name], select[name]")) el.value = "";
        apply(form);
      }}
    >
      {children}
    </form>
  );
}
