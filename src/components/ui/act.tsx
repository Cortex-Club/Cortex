"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { confirmDialog } from "./confirm";

/** A button that calls an API endpoint, then refreshes server data. Shows errors inline. */
export function Act({
  url,
  method = "POST",
  body,
  children,
  className = "btn sm",
  confirm,
  promptReason,
  redirect,
  onDone,
}: {
  url: string;
  method?: "POST" | "PUT" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
  children: ReactNode;
  className?: string;
  confirm?: string;
  promptReason?: string; // asks for a reason and sends it as body.reason (or body.note via reasonKey below)
  redirect?: string;
  onDone?: "none";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  async function run() {
    let extra: Record<string, unknown> = {};
    if (confirm || promptReason) {
      const danger = /danger/.test(className) || undefined;
      const r = await confirmDialog({ message: confirm ?? promptReason ?? "", reason: promptReason, danger, confirmLabel: promptReason ? (typeof children === "string" ? children : undefined) : undefined });
      if (r === null) return;
      if (promptReason) extra = { reason: r, note: r };
    }
    setBusy(true);
    setErr("");
    try {
      await api(url, { method, body: { ...body, ...extra } });
      setDone(true);
      setTimeout(() => setDone(false), 2000);
      if (redirect) router.push(redirect);
      if (onDone !== "none") router.refresh();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Network problem.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 4 }}>
      <button type="button" className={`${className}${done ? " is-done" : ""}`} onClick={run} disabled={busy} aria-busy={busy}>
        {done ? <><span aria-hidden="true">✓</span> Done</> : children}
      </button>
      {err && <span className="err small" role="alert" style={{ color: "var(--accent)" }}>{err}</span>}
    </span>
  );
}

/** Optimistic toggle used for bookmarks, saves, votes and interest buttons. */
export function Toggle({
  url,
  initial,
  onLabel,
  offLabel,
  field,
  className = "btn sm",
  signInHref,
  body,
  countField,
  initialCount,
}: {
  url: string;
  initial: boolean;
  onLabel: ReactNode;
  offLabel: ReactNode;
  field: string; // response field carrying the new state
  className?: string;
  signInHref?: string; // when set, the button sends visitors to sign in instead of calling the API
  body?: Record<string, unknown>;
  countField?: string;
  initialCount?: number;
}) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function click() {
    if (signInHref) return router.push(signInHref);
    // Optimistic: flip at once, settle on the server's answer, roll back on failure.
    const was = on;
    setOn(!was);
    setBusy(true);
    setErr("");
    try {
      const r = await api<Record<string, unknown>>(url, { body });
      setOn(!!r[field]);
      if (countField && typeof r[countField] === "number") setCount(r[countField] as number);
      router.refresh();
    } catch (e) {
      setOn(was);
      setErr(e instanceof ApiError ? e.message : "Network problem.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 4 }}>
      <button type="button" className={`${className} ${on ? "on" : ""}`} aria-pressed={on} onClick={click} disabled={busy} aria-busy={busy}>
        {on ? onLabel : offLabel}
        {count !== undefined && <span aria-label={`${count} total`}> · {count}</span>}
      </button>
      {err && <span className="small" role="alert" style={{ color: "var(--accent)" }}>{err}</span>}
    </span>
  );
}
