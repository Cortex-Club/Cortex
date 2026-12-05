"use client";

import { useEffect } from "react";

/** Block copying page text while leaving editable form values usable. */
export function CopyGuard() {
  useEffect(() => {
    const preventPageCopy = (event: ClipboardEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]')) return;
      event.preventDefault();
    };

    document.addEventListener("copy", preventPageCopy, true);
    return () => document.removeEventListener("copy", preventPageCopy, true);
  }, []);

  return null;
}
