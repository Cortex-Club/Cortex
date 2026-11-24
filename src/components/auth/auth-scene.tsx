import type { ReactNode } from "react";

/** Sign-in, sign-up and recovery pages: a quiet statement on the left, the form on the right (form only on phones). */
export function AuthScene({ children }: { children: ReactNode }) {
  return (
    <section className="auth-scene">
      <div className="auth-wrap">
        <aside className="auth-side" aria-hidden="true">
          <p className="auth-side-k">CORTEX</p>
          <p className="auth-side-line">Think. Explore. <em>Build.</em></p>
          <p className="auth-side-note">Roadmaps, research, events and the people behind them. One account.</p>
        </aside>
        <div className="auth-card">{children}</div>
      </div>
    </section>
  );
}
