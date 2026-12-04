"use client";

import { useEffect } from "react";

/** Prevents selecting/copying page copy while leaving form editing and pasting available. */
export function TextCopyGuard() {
  useEffect(() => {
    const allowCopyFromForm = (event: ClipboardEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
    };
    document.addEventListener("copy", allowCopyFromForm, true);
    document.addEventListener("cut", allowCopyFromForm, true);
    return () => {
      document.removeEventListener("copy", allowCopyFromForm, true);
      document.removeEventListener("cut", allowCopyFromForm, true);
    };
  }, []);

  return null;
}
