"use client";

import { useEffect } from "react";

/** Counts one view per browser session per article. */
export function ViewPing({ id }: { id: string }) {
  useEffect(() => {
    const k = `cortex-view-${id}`;
    try {
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, "1");
    } catch {}
    fetch(`/api/posts/${id}/view`, { method: "POST" }).catch(() => {});
  }, [id]);
  return null;
}
