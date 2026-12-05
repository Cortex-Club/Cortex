"use client";

import { useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";

export function ReportButton({ type, id, signedIn, small }: { type: "post" | "comment"; id: string; signedIn: boolean; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("spam");
  const [details, setDetails] = useState("");
  const [state, setState] = useState<"idle" | "sent" | string>("idle");

  if (!signedIn) return <Link href="/login" className={small ? "" : "btn sm"} style={small ? { fontWeight: 600 } : undefined}>Report</Link>;
  if (state === "sent") return <span className="small muted">Thanks — reported.</span>;

  return (
    <span style={{ position: "relative" }}>
      <button type="button" className={small ? undefined : "btn sm"} onClick={() => setOpen((o) => !o)} aria-expanded={open}>Report</button>
      {open && (
        <span className="card" style={{ position: "absolute", zIndex: 20, left: 0, top: "calc(100% + 8px)", width: 280, display: "grid", gap: 10, padding: 14, boxShadow: "var(--shadow)" }}>
          <label className="label" htmlFor={`rr-${id}`}>Why are you reporting this?</label>
          <select id={`rr-${id}`} className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="spam">Spam</option><option value="abuse">Abuse or harassment</option><option value="misinformation">Misinformation</option><option value="off-topic">Off-topic</option><option value="other">Other</option>
          </select>
          <textarea className="input" rows={2} placeholder="Details (optional)" value={details} onChange={(e) => setDetails(e.target.value)} />
          {state !== "idle" && <span className="small" style={{ color: "var(--accent)" }}>{state}</span>}
          <span className="row">
            <button type="button" className="btn sm primary" onClick={async () => {
              try { await api("/api/reports", { body: { targetType: type, targetId: id, reason, details: details || undefined } }); setState("sent"); }
              catch (e) { setState(e instanceof ApiError ? e.message : "Network problem."); }
            }}>Send report</button>
            <button type="button" className="btn sm" onClick={() => setOpen(false)}>Cancel</button>
          </span>
        </span>
      )}
    </span>
  );
}
