"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { confirmDialog } from "@/components/ui/confirm";

type Step = { kind: "idle" } | { kind: "scan"; qr: string; secret: string } | { kind: "codes"; codes: string[] };

/** Settings card: turn two-factor login on (password → scan → confirm code → recovery codes), regenerate codes, or turn it off. */
export function TwoFactor({ enabled, hasPassword, codesLeft }: { enabled: boolean; hasPassword: boolean; codesLeft: number }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [invalid, setInvalid] = useState(false);

  async function call<T>(url: string, body: Record<string, unknown>, done: (r: T) => void) {
    setBusy(true);
    setErr("");
    setInvalid(false);
    try {
      done(await api<T>(url, { method: "POST", body }));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Network problem. Please try again.");
      setInvalid(e instanceof ApiError && [400, 401, 422].includes(e.status));
    } finally {
      setBusy(false);
    }
  }
  const finish = () => { setStep({ kind: "idle" }); setCode(""); router.refresh(); };

  if (step.kind === "codes") {
    return (
      <div className="stack">
        <p className="small"><b>Save these recovery codes now.</b> Each one signs you in once if you lose your phone. They will not be shown again.</p>
        <pre className="recovery-codes" style={{ fontFamily: "var(--mono, monospace)", padding: 12, border: "1px solid var(--line)", columns: 2 }}>{step.codes.join("\n")}</pre>
        <div className="row">
          <button type="button" className="btn sm" onClick={() => navigator.clipboard?.writeText(step.codes.join("\n"))}>Copy codes</button>
          <button type="button" className="btn sm primary" onClick={finish}>I saved them</button>
        </div>
      </div>
    );
  }

  const codeInput = (
    <label className="field">
      <span>Code from your app{enabled ? " (or a recovery code)" : ""}</span>
      <input className="input" value={code} onChange={(e) => { setCode(e.target.value); setInvalid(false); }} autoComplete="one-time-code" inputMode={enabled ? "text" : "numeric"} placeholder="123456" aria-invalid={invalid || undefined} aria-describedby={err ? "two-factor-error" : undefined} />
    </label>
  );
  const error = err && <p id="two-factor-error" className="alert error" role="alert">{err}</p>;

  if (step.kind === "scan") {
    return (
      <form className="stack" onSubmit={(e) => { e.preventDefault(); call<{ recoveryCodes: string[] }>("/api/me/2fa/enable", { code }, (r) => { setCode(""); setStep({ kind: "codes", codes: r.recoveryCodes }); }); }}>
        <p className="small">Scan this with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy…), then enter the 6-digit code it shows.</p>
        {/* As an <img>, the SVG can never run script, whatever it contains. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(step.qr)}`} alt="QR code for your authenticator app" width={180} height={180} style={{ background: "#fff", padding: 8 }} />
        <p className="small muted">Can&apos;t scan? Enter this key: <code style={{ wordBreak: "break-all" }}>{step.secret.match(/.{1,4}/g)?.join(" ")}</code></p>
        {codeInput}
        {error}
        <div className="row">
          <button className="btn sm primary" disabled={busy || code.trim().length < 6}>Turn on</button>
          <button type="button" className="btn sm" onClick={() => setStep({ kind: "idle" })}>Cancel</button>
        </div>
      </form>
    );
  }

  if (!enabled) {
    return (
      <form className="stack" onSubmit={(e) => { e.preventDefault(); call<{ qr: string; secret: string }>("/api/me/2fa/setup", { password }, (r) => { setPassword(""); setStep({ kind: "scan", ...r }); }); }}>
        <p className="muted small">Off. With it on, signing in also needs a code from an app on your phone, so a leaked password alone is not enough.{!hasPassword && " Sign in again with Google or GitHub just before setting it up."}</p>
        {hasPassword && (
          <label className="field">
            <span>Current password</span>
            <input className="input" type="password" value={password} onChange={(e) => { setPassword(e.target.value); setInvalid(false); }} autoComplete="current-password" aria-invalid={invalid || undefined} aria-describedby={err ? "two-factor-error" : undefined} />
          </label>
        )}
        {error}
        <div><button className="btn sm primary" disabled={busy || (hasPassword && !password)}>Set up two-factor login</button></div>
      </form>
    );
  }

  return (
    <div className="stack">
      <p className="small"><b>On.</b> {codesLeft} recovery code{codesLeft === 1 ? "" : "s"} left.</p>
      {codeInput}
      {error}
      <div className="row">
        <button type="button" className="btn sm" disabled={busy || code.trim().length < 6} onClick={() => call<{ recoveryCodes: string[] }>("/api/me/2fa/recovery-codes", { code }, (r) => { setCode(""); setStep({ kind: "codes", codes: r.recoveryCodes }); })}>New recovery codes</button>
        <button type="button" className="btn sm danger" disabled={busy || code.trim().length < 6} onClick={async () => (await confirmDialog({ message: "Turn off two-factor login?" })) !== null && call("/api/me/2fa/disable", { code }, finish)}>Turn off</button>
      </div>
    </div>
  );
}
