import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";

export async function settingsViewer(path: string) {
  const v = await getViewer();
  if (!v) redirect(`/login?next=${path}`);
  return v;
}

export function SettingsHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="set-head">
      <p className="eyebrow">Settings</p>
      <h1>{title}</h1>
      {children && <p className="muted">{children}</p>}
    </header>
  );
}

/** One settings row: what it is on the left, the form on the right (stacked on phones). */
export function Section({ id, title, desc, children }: { id: string; title: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <section className="set-row" aria-labelledby={id}>
      <div className="set-row-label">
        <h2 id={id}>{title}</h2>
        {desc && <p className="small muted">{desc}</p>}
      </div>
      <div className="set-row-body">{children}</div>
    </section>
  );
}
