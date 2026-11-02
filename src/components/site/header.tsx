import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { Wordmark } from "../brand/logo";
import { Avatar } from "../ui/misc";
import { ThemeToggle } from "./theme-toggle";
import { HeaderNav } from "./header-nav";
import { LogoutButton } from "./logout-button";

export async function SiteHeader() {
  const v = await getViewer();
  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="brand" aria-label="CORTEX — AI & Machine Learning Society, home">
          <Wordmark accent label={false} />
          <span className="sub">AI &amp; ML Society</span>
        </Link>
        <HeaderNav>
          <ThemeToggle />
          {v ? (
            <details className="user-menu">
              <summary aria-label="Account menu">
                <Avatar name={v.name} src={v.avatarUrl} />
              </summary>
              <div className="pop">
                <span className="small muted" style={{ padding: "6px 12px" }}>{v.name}</span>
                <Link href="/dashboard">Dashboard</Link>
                {v.slug && <Link href={`/members/${v.slug}`}>My public profile</Link>}
                <Link href="/dashboard/settings">Settings</Link>
                {v.isLead && <Link href="/lead">Division lead</Link>}
                {hasAdminAccess(v) && <Link href="/admin">Administration</Link>}
                <LogoutButton />
              </div>
            </details>
          ) : (
            <span className="row auth-links" style={{ gap: 8 }}>
              <Link href="/login" className="btn sm ghost-link">Sign in</Link>
              <Link href="/join" className="btn sm primary">Join CORTEX</Link>
            </span>
          )}
        </HeaderNav>
      </div>
    </header>
  );
}
