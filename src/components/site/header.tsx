import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { cachedSetting } from "@/server/public-data";
import { Avatar } from "@/components/ui/misc";
import { LogoutButton } from "@/components/site/logout-button";
import { ThemeToggle } from "./theme-toggle";
import { Nav } from "./nav";
import { CortexLogo } from "@/components/brand/cortex-logo";

export async function SiteHeader() {
  const [v, join] = await Promise.all([getViewer(), cachedSetting("join")]);
  const account = v ? (
    <details className="user-menu">
      <summary aria-label="Account menu"><Avatar name={v.name} src={v.avatarUrl} /></summary>
      <div className="user-pop">
        <div className="user-pop-head"><b>{v.name}</b><span>{v.isMember ? "Community member" : "Learner"}</span></div>
        <Link href="/dashboard">Dashboard</Link>
        {v.slug && <Link href={`/members/${v.slug}`}>Public profile</Link>}
        <Link href="/dashboard/settings/profile">Settings</Link>
        {v.isLead && <Link href="/lead">Division lead</Link>}
        {hasAdminAccess(v) && <Link href="/admin">Administration</Link>}
        <LogoutButton />
      </div>
    </details>
  ) : <Link href="/login" className="nav-signin">Sign in</Link>;
  const cta = join.applicationsOpen && v?.membership !== "approved"
    ? <Link href="/join" className="btn sm primary">Apply now</Link>
    : v ? <Link href="/dashboard" className="btn sm primary">Dashboard</Link> : <Link href="/register" className="btn sm primary">Create account</Link>;
  return (
    <Nav
      brand={<Link href="/" className="brand" aria-label="CORTEX home"><CortexLogo className="brand-logo" /></Link>}
      theme={<ThemeToggle />}
      account={account}
      cta={cta}
    />
  );
}
