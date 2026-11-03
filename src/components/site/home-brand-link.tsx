"use client";

import type { ReactNode, MouseEvent } from "react";

export function HomeBrandLink({ children }: { children: ReactNode }) {
  const replayHomeIntro = (event: MouseEvent<HTMLAnchorElement>) => {
    if (window.location.pathname !== "/") return;
    event.preventDefault();
    window.location.reload();
  };

  return <a href="/" className="brand" aria-label="CORTEX — AI-Focused Society, home" onClick={replayHomeIntro}>{children}</a>;
}
