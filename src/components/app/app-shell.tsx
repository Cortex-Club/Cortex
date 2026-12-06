import { Sidebar, type NavItem } from "./sidebar";

/** Dashboard, Settings and Admin: a fixed sidebar separated from the content by one line. */
export function AppShell({ items, label, tabs, className = "", children }: { items: (NavItem | null)[]; label: string; tabs?: Record<string, string>; className?: string; children: React.ReactNode }) {
  return (
    <div className={`app-shell ${className}`}>
      <aside className="app-side" data-lenis-prevent><Sidebar items={compactNav(items)} label={label} tabs={tabs} /></aside>
      <div className="app-main" data-lenis-prevent><div className="app-motion">{children}</div></div>
    </div>
  );
}

/** Items the viewer may not see come in as null; a group caption left with no links under it is dropped. */
function compactNav(items: (NavItem | null)[]): NavItem[] {
  const out: NavItem[] = [];
  for (const it of items) {
    if (!it) continue;
    if ("group" in it && out.length && "group" in out[out.length - 1]) out.pop();
    out.push(it);
  }
  if (out.length && "group" in out[out.length - 1]) out.pop();
  return out;
}
