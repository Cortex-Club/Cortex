import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { hasAdminAccess } from "@/lib/access";
import { getSetting } from "@/server/site";
import { Avatar } from "@/components/ui/misc";
import { LogoutButton } from "@/components/site/logout-button";
import { ThemeToggle } from "./theme-toggle";
import { Nav } from "./nav";

export async function SiteHeader() {
  const [v, join] = await Promise.all([getViewer(), getSetting("join")]);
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
      brand={<Link href="/" className="brand" aria-label="CORTEX home">{/* The CORTEX logo from the media kit (wordmark only). Light letters on the dark theme, dark letters on light. */}
        <img className="brand-logo on-dark" src="/brand/cortex-wordmark-on-dark.png" alt="" width={640} height={102} />
        <img className="brand-logo on-light" src="/brand/cortex-wordmark-on-light.png" alt="" width={640} height={102} /></Link>}
      theme={<ThemeToggle />}
      account={account}
      cta={cta}
    />
  );
}
