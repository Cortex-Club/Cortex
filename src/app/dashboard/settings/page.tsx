import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMIC_YEARS, BRANCHES, DEFAULT_EMAIL_PREFS } from "@/lib/constants";
import { parseJson, parseList } from "@/lib/utils";
import { AutoForm } from "@/components/ui/auto-form";
import { InterestPicker } from "@/components/profile/interest-picker";
import { TwoFactor } from "@/components/profile/two-factor";
import { PageHead } from "@/components/ui/page-head";
import { Act } from "@/components/ui/act";
import { GithubLogo, GoogleLogo } from "@phosphor-icons/react/ssr";
import { OAUTH_ERRORS } from "@/components/auth/oauth-buttons";
import { PROVIDERS, enabledProviders } from "@/lib/oauth";

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const PROVIDER_UI = { google: { label: "Google", Icon: GoogleLogo }, github: { label: "GitHub", Icon: GithubLogo } } as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ oauth_error?: string; oauth_linked?: string }> }) {
  const { oauth_error, oauth_linked } = await searchParams;
  const v = await getViewer();
  if (!v) redirect("/login?next=/dashboard/settings");
  const [p, user, divisions, accounts, sessions] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { userId: v.id } }),
    db.user.findUniqueOrThrow({ where: { id: v.id } }),
    db.division.findMany({ orderBy: { sortOrder: "asc" } }),
    db.oAuthAccount.findMany({ where: { userId: v.id }, select: { provider: true, email: true } }),
    db.session.count({ where: { userId: v.id, expiresAt: { gt: new Date() } } }),
  ]);
  const hasPassword = !!user.passwordHash;
  const enabled = enabledProviders();
  const connected = PROVIDERS.filter((pr) => enabled.includes(pr) || accounts.some((a) => a.provider === pr));
  const prefs = { ...DEFAULT_EMAIL_PREFS, ...parseJson<Partial<typeof DEFAULT_EMAIL_PREFS>>(user.emailPrefs, {}) };
  const canPickDivision = v.isMember || v.isAdmin;
  return (
    <>
      <PageHead eyebrow="Account" title="Settings">Your login email is never shown publicly. Contact details below are optional and private by default.</PageHead>
      <div className="container" style={{ paddingBottom: 80, maxWidth: 900 }}>
        <div className="stack">
          <section className="card" aria-labelledby="s-profile">
            <h2 id="s-profile" style={{ fontSize: "1rem" }}>Public profile</h2>
            <AutoForm
              columns
              url="/api/me/profile"
              method="PATCH"
              submitLabel="Save profile"
              initial={{ username: p.slug, displayName: p.displayName, avatarUrl: p.avatarUrl ?? "", branch: p.branch ?? "", academicYear: p.academicYear ?? "", bio: p.bio ?? "", skills: parseList(p.skills), githubUrl: p.githubUrl ?? "", xUrl: p.xUrl ?? "", divisionId: p.divisionId ?? "", isPublic: p.isPublic }}
              fields={[
                { name: "username", label: "Username", required: true, autoComplete: "username", help: `Your profile link is /members/${p.slug}. 3–30 lowercase letters, numbers or hyphens. Must be unique.` },
                { name: "displayName", label: "Display name", required: true },
                { name: "avatarUrl", label: "Profile photo", type: "image" },
                { name: "branch", label: "Branch", type: "select", options: BRANCHES.map((b) => ({ value: b, label: b })) },
                { name: "academicYear", label: "Academic year", type: "select", options: ACADEMIC_YEARS.map((b) => ({ value: b, label: b })) },
                ...(canPickDivision ? [{ name: "divisionId", label: "Division", type: "select" as const, options: divisions.map((d) => ({ value: d.id, label: d.name })) }] : []),
                { name: "skills", label: "Skills", type: "list", placeholder: "Python, PyTorch, SQL" },
                { name: "githubUrl", label: "GitHub URL", type: "url", placeholder: "https://github.com/you" },
                { name: "xUrl", label: "X URL", type: "url", placeholder: "https://x.com/you" },
                { name: "bio", label: "Short biography", type: "textarea", rows: 4, full: true },
                { name: "isPublic", label: "Show my profile in the public directory", help: "Community members are listed by default. Turn this off to hide your profile from search and the directory.", type: "checkbox", full: true },
              ]}
            />
            <div className="interest-settings">
              <h3>Technical interests</h3>
              <InterestPicker initialInterests={parseList(p.interests)} />
            </div>
          </section>

          <section className="card" aria-labelledby="s-contact">
            <h2 id="s-contact" style={{ fontSize: "1rem" }}>Contact privacy</h2>
            <p className="small muted">Only approved CORTEX Community members can ever see these, and only the ones you switch on. They are never included in public pages, API responses, search or page source for anyone else.</p>
            <AutoForm
              columns
              url="/api/me/profile"
              method="PATCH"
              submitLabel="Save contact settings"
              initial={{ contactEmail: p.contactEmail ?? "", contactPhone: p.contactPhone ?? "", showEmail: p.showEmail, showPhone: p.showPhone }}
              fields={[
                { name: "contactEmail", label: "Contact email (optional)", type: "email", help: "Separate from your login email." },
                { name: "contactPhone", label: "Phone (optional)", type: "text" },
                { name: "showEmail", label: "Let Community members see my email", type: "checkbox" },
                { name: "showPhone", label: "Let Community members see my phone", type: "checkbox" },
              ]}
            />
          </section>

          <section className="card" aria-labelledby="s-mail">
            <h2 id="s-mail" style={{ fontSize: "1rem" }}>Email notifications</h2>
            <p className="small muted">Account security and membership decisions are always emailed. Everything else is optional.</p>
            <AutoForm
              url="/api/me/settings"
              method="PATCH"
              submitLabel="Save preferences"
              initial={prefs}
              fields={[
                { name: "discussions", label: "Questions and replies on my articles and comments", type: "checkbox" },
                { name: "teams", label: "Team requests, invitations and project updates", type: "checkbox" },
                { name: "announcements", label: "Society announcements", type: "checkbox" },
                { name: "moderation", label: "Moderation notices about my content", type: "checkbox" },
              ]}
            />
          </section>

          {connected.length > 0 && (
            <section className="card" aria-labelledby="s-oauth">
              <h2 id="s-oauth" style={{ fontSize: "1rem" }}>Connected accounts</h2>
              <p className="muted small">Sign in with these instead of a password.</p>
              {oauth_error && <p className="alert" role="alert">{OAUTH_ERRORS[oauth_error] ?? OAUTH_ERRORS.failed}</p>}
              {oauth_linked && <p className="alert ok" role="status">Connected.</p>}
              <ul className="connected">
                {connected.map((pr) => {
                  const acc = accounts.find((a) => a.provider === pr);
                  const { label, Icon } = PROVIDER_UI[pr];
                  return (
                    <li key={pr}>
                      <span className="connected-name"><Icon size={18} aria-hidden="true" />{label}{acc?.email && <span className="muted small" style={{ fontWeight: 400 }}>{acc.email}</span>}</span>
                      {acc ? (
                        <Act url={`/api/me/oauth/${pr}`} method="DELETE" confirm={`Disconnect ${label}?`}>Disconnect</Act>
                      ) : (
                        <a className="btn sm" href={`/api/auth/oauth/${pr}/start`}>Connect</a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="card" aria-labelledby="s-pw">
            <h2 id="s-pw" style={{ fontSize: "1rem" }}>{hasPassword ? "Password" : "Set a password"}</h2>
            {hasPassword ? (
            <AutoForm
              url="/api/auth/change-password"
              submitLabel="Change password"
              reset
              successMessage="Password changed. Other devices were signed out."
              fields={[
                { name: "current", label: "Current password", type: "password", autoComplete: "current-password" },
                { name: "next", label: "New password", type: "password", autoComplete: "new-password", help: "At least 10 characters, with a letter and a number." },
              ]}
            />
            ) : (
              <>
                <p className="muted small">You sign in with a connected account. To also sign in with your email, we&apos;ll send a link to {user.email} where you can choose a password.</p>
                <AutoForm
                  url="/api/auth/forgot-password"
                  extra={{ email: user.email }}
                  fields={[]}
                  submitLabel="Email me a link"
                  successMessage="Check your inbox for the link."
                  refresh={false}
                />
              </>
            )}
          </section>

          <section className="card" aria-labelledby="s-2fa">
            <h2 id="s-2fa" style={{ fontSize: "1rem" }}>Two-factor login</h2>
            <TwoFactor enabled={!!user.totpEnabledAt} hasPassword={hasPassword} codesLeft={parseList(user.recoveryCodes).length} />
          </section>

          <section className="card" aria-labelledby="s-data">
            <h2 id="s-data" style={{ fontSize: "1rem" }}>Your data</h2>
            <p className="muted small">Download a copy of everything CORTEX holds about you: profile, applications, registrations, writing, saves and progress.</p>
            <p><a className="btn sm" href="/api/me/export" download>Download my data (JSON)</a></p>
            <details>
              <summary className="small">Delete my account</summary>
              <div className="stack" style={{ marginTop: 12 }}>
                <p className="small">This signs you out everywhere and erases your profile, contact details, applications, event registrations, saves, progress and team memberships. It cannot be undone. Articles, comments and challenges you published stay up, credited to &ldquo;Deleted member&rdquo;, so other people&apos;s replies keep their context.</p>
                <AutoForm
                  url="/api/me/delete"
                  submitLabel="Delete my account forever"
                  successMessage="Your account has been deleted."
                  redirect="/"
                  hard
                  fields={[
                    { name: "confirm", label: 'Type "delete my account"', type: "text", required: true, autoComplete: "off" },
                    ...(hasPassword ? [{ name: "password", label: "Password", type: "password" as const, autoComplete: "current-password", required: true }] : []),
                    ...(user.totpEnabledAt ? [{ name: "code", label: "Code from your authenticator app", type: "text" as const, autoComplete: "one-time-code", required: true }] : []),
                  ]}
                />
                {!hasPassword && <p className="muted small">You sign in with Google or GitHub: sign in again just before deleting.</p>}
              </div>
            </details>
          </section>

          <section className="card" aria-labelledby="s-sessions">
            <h2 id="s-sessions" style={{ fontSize: "1rem" }}>Signed-in devices</h2>
            <p className="muted small">You are signed in on {sessions} {sessions === 1 ? "device" : "devices"}, including this one.</p>
            {sessions > 1 && <Act url="/api/auth/logout-others" confirm="Sign out of every other device?">Sign out of other devices</Act>}
          </section>
        </div>
      </div>
    </>
  );
}
