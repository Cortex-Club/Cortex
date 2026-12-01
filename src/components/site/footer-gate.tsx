"use client";

import { usePathname } from "next/navigation";

/** The site footer on every public page; the signed-in workspaces (admin, dashboard, lead, welcome) have their own chrome. */
export function FooterGate({ children }: { children: React.ReactNode }) {
  return /^\/(admin|dashboard|lead|welcome)(\/|$)/.test(usePathname()) ? null : children;
}
