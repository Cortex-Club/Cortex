import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { Wordmark } from "../brand/logo";
import { Avatar } from "../ui/misc";
import { ThemeToggle } from "./theme-toggle";
import { HeaderNav } from "./header-nav";
import { LogoutButton } from "./logout-button";
import { HomeBrandLink } from "./home-brand-link";
import { getSetting } from "@/server/site";

export async function SiteHeader() {
  const [v, join] = await Promise.all([getViewer(), getSetting("join")]);
  return (
    <header className="site-header">
      <div className="container">
        <HomeBrandLink>
          <Wordmark accent label={false} />
          <span className="sub">AI-Focused Society</span>
        </HomeBrandLink>
        <HeaderNav mobileTheme={<ThemeToggle />}>
          <ThemeToggle />
          {v ? (
            <details className="user-menu">
              <summary aria-label="Account menu">
                <Avatar name={v.name} src={v.avatarUrl} />
              </summary>
              <div className="pop">
                <span className="small muted" style={{ padding: "6px 12px" }}>{v.name}</span>
                <span className="small" style={{ padding: "0 12px 7px", color: "var(--accent)" }}>{v.isMember ? "Community member" : "Learner"}</span>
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
            </span>
          )}
          {join.applicationsOpen && <Link href="/join" className="btn sm primary nav-apply">Apply Now <span aria-hidden="true">→</span></Link>}
        </HeaderNav>
      </div>
    </header>
  );
}
