"use client";

import { useEffect } from "react";

/** Keep page copy disabled while leaving form editing and pasting usable. */
export function CopyGuard() {
  useEffect(() => {
    const blockPageCopy = (event: ClipboardEvent) => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), .allow-copy")) return;
      event.preventDefault();
    };
    document.addEventListener("copy", blockPageCopy);
    return () => document.removeEventListener("copy", blockPageCopy);
  }, []);

  return null;
}
