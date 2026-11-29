"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";

/** "@username" input with a live availability hint (debounced, checked by GET /api/me/username-available). */
export function UsernameField({ value, onChange, current, error, id = "f-username" }: { value: string; onChange: (v: string) => void; current: string; error?: string; id?: string }) {
  const [hint, setHint] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const u = value.trim().toLowerCase();
    if (!u || u === current) { setHint(null); return; }
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; reason: string | null }>(`/api/me/username-available?u=${encodeURIComponent(u)}`);
        setHint(r.available ? { ok: true, text: "Available" } : { ok: false, text: r.reason ?? "Not available" });
      } catch { setHint(null); }
    }, 350);
    return () => clearTimeout(t);
  }, [value, current]);
  const shown = error ?? (hint && !hint.ok ? hint.text : undefined);
  return (
    <div className="field">
      <label htmlFor={id}>Username <span aria-hidden="true" style={{ color: "var(--accent)" }}>*</span></label>
      <div className="input-prefix">
        <span aria-hidden="true">@</span>
        <input id={id} name="username" className="input" required autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={30}
          value={value} onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
          aria-invalid={shown ? true : undefined} aria-describedby={`${id}-hint`} />
      </div>
      <span id={`${id}-hint`} className={shown ? "err" : hint?.ok ? "help ok" : "help"} role="status">
        {shown ?? (hint?.ok ? `✓ Available · cortexdce.club/members/${value}` : `Your profile link: /members/${value || "…"}`)}
      </span>
    </div>
  );
}
