"use client";

import { useState } from "react";
import { NOTICE_COOKIE } from "@/lib/utils";

/** The site-wide notice: a scrolling line (still for reduced motion) with a close button. */
export function NoticeBar({ id, title, body }: { id: string; title: string; body: string }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const line = body.replace(/\s+/g, " ");
  const short = line.length > 220 ? `${line.slice(0, 217).trimEnd()}…` : line;
  // About 70px a second whatever the length, so a short notice does not crawl and a long one does not race.
  const seconds = Math.max(14, (title.length + short.length + 12) * 0.13);
  const text = (
    <span className="announce-item">
      <strong>{title}</strong>
      <span>{short}</span>
    </span>
  );
  return (
    <div className="announce" role="note" aria-label="Site notice">
      <b>Notice</b>
      <div className="announce-track" title={`${title}: ${body}`}>
        {/* Two copies make the loop seamless; the second is for the animation only. */}
        <div className="announce-run" style={{ animationDuration: `${seconds}s` }}>{text}<span aria-hidden="true">{text}</span></div>
      </div>
      <button type="button" className="announce-close" aria-label="Close notice"
        onClick={() => { document.cookie = `${NOTICE_COOKIE}=${id}; path=/; max-age=${60 * 60 * 24 * 60}; samesite=lax`; setOpen(false); }}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}
