"use client";

// Last-resort page when the root layout itself fails. It replaces the whole document, so the site's CSS, fonts
// and theme are unavailable: everything it needs is inline. Colours follow the site's dark default.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#09090a", color: "#eeede9", fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif", padding: 16 }}>
        <title>Something went wrong · CORTEX</title>
        <main style={{ maxWidth: 520 }}>
          <p style={{ letterSpacing: ".18em", fontSize: 12, color: "#D6002F", fontWeight: 700, margin: 0 }}>CORTEX · 500</p>
          <h1 style={{ fontSize: 28, margin: "12px 0" }}>Something went wrong.</h1>
          <p style={{ color: "#a3a3a0", lineHeight: 1.6 }}>The site hit an unexpected problem. Try again in a moment.</p>
          {digest && <p style={{ color: "#a3a3a0", fontSize: 13 }}>Reference: <code>{digest}</code></p>}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 20 }}>
            <button type="button" onClick={() => retry()} style={{ background: "#D6002F", color: "#fff", border: 0, padding: "12px 20px", fontWeight: 600, cursor: "pointer" }}>Try again</button>
            {/* Plain <a>: a full reload rebuilds the root layout that just failed. */}
            <a href="/" style={{ color: "#eeede9", border: "1px solid #3a3a38", padding: "11px 20px", textDecoration: "none" }}>Back to CORTEX</a>
          </div>
        </main>
      </body>
    </html>
  );
}
