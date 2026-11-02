"use client";

import { api } from "@/lib/api-client";

export function LogoutButton() {
  return (
    <button
      type="button"
      onClick={async () => {
        await api("/api/auth/logout", { method: "POST" }).catch(() => {});
        window.location.href = "/";
      }}
    >
      Sign out
    </button>
  );
}
