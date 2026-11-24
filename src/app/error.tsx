"use client";

import Link from "next/link";

// Shown when a page under the root layout throws. Production hides server error details; `digest` matches the
// server log line, so a member can quote it when reporting the problem.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return <section className="not-found container" aria-labelledby="error-title">
    <span className="nf-code" aria-hidden="true">500</span>
    <span className="eyebrow">Signal lost</span>
    <h1 id="error-title">Something went wrong.</h1>
    <p className="muted">This page hit an unexpected problem on our side. Try again, or head back to CORTEX.</p>
    {digest && <p className="small muted">Reference: <code>{digest}</code></p>}
    <div className="row"><button type="button" className="btn primary" onClick={() => retry()}>Try again</button><Link href="/" className="btn">Back to CORTEX</Link></div>
  </section>;
}
