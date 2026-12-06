"use client";

import { api } from "@/lib/api-client";

export function LogoutButton() {
  return (
    <button
      type="button"
      onClick={async () => {
        await api("/api/auth/logout", { method: "POST" }).catch(() => {});
        // Form answers saved while typing (AutoForm drafts) stay on this device; drop them so the next person can't read them.
        try { Object.keys(localStorage).filter((k) => k.startsWith("cortex-draft:")).forEach((k) => localStorage.removeItem(k)); } catch {}
        window.location.href = "/";
      }}
    >
      Sign out
    </button>
  );
}
