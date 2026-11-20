"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";

// The token is consumed only on an explicit click, so link-preview bots cannot burn it.
export function VerifyPanel({ token, signedIn, verified, email }: { token?: string; signedIn: boolean; verified: boolean; email?: string }) {
  const router = useRouter();
  const [state, setState] = useState<{ kind: "idle" | "ok" | "err" | "sent"; text?: string }>({ kind: "idle" });
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, ok: { kind: "ok" | "sent"; text: string }) {
    setBusy(true);
    try {
      await fn();
      setState(ok);
      router.refresh();
    } catch (e) {
      setState({ kind: "err", text: e instanceof ApiError ? e.message : "Network problem." });
    } finally {
      setBusy(false);
    }
  }

  if (state.kind === "ok" || (verified && !token)) {
    return (
      <>
        <p className="alert ok">Your email is verified. You now have full access to your account.</p>
        <Link href="/welcome?next=/dashboard" className="btn primary">Continue</Link>
      </>
    );
  }
  return (
    <div className="stack">
      {state.kind === "err" && <p className="alert" role="alert">{state.text}</p>}
      {state.kind === "sent" && <p className="alert ok" role="status">{state.text}</p>}
      {token && !signedIn ? (
        <p className="muted">
          Sign in to the account you created to finish verifying.{" "}
          <Link href={`/login?next=${encodeURIComponent(`/verify-email?token=${token}`)}`} className="link">Sign in</Link>
        </p>
      ) : token ? (
        <>
          <p className="muted">Confirm that you want to verify this email address.</p>
          <button className="btn primary" disabled={busy} onClick={() => run(() => api("/api/auth/verify", { body: { token } }), { kind: "ok", text: "" })}>
            {busy ? "Verifying…" : "Verify my email"}
          </button>
        </>
      ) : signedIn ? (
        <p className="muted">We sent a verification link to <b style={{ color: "var(--fg)" }}>{email}</b>. Open it to activate your account. Until then you can browse, but you cannot post, save or apply.</p>
      ) : (
        <p className="muted">Open the verification link from your email. <Link href="/login" className="link">Sign in</Link> to request another.</p>
      )}
      {signedIn && !verified && (
        <button className="btn" disabled={busy} onClick={() => run(() => api("/api/auth/resend-verification", { method: "POST" }), { kind: "sent", text: "A new verification email has been sent." })}>
          Resend verification email
        </button>
      )}
    </div>
  );
}
