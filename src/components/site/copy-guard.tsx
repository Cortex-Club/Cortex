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
    const protectImages = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest("img, svg, picture, .wordmark")) event.preventDefault();
    };
    document.addEventListener("copy", blockPageCopy);
    document.addEventListener("contextmenu", protectImages);
    document.addEventListener("dragstart", protectImages);
    return () => {
      document.removeEventListener("copy", blockPageCopy);
      document.removeEventListener("contextmenu", protectImages);
      document.removeEventListener("dragstart", protectImages);
    };
  }, []);

  return null;
}
