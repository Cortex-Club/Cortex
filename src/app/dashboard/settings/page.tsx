import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMIC_YEARS, BRANCHES, DEFAULT_EMAIL_PREFS } from "@/lib/constants";
import { parseJson, parseList } from "@/lib/utils";
import { AutoForm } from "@/components/ui/auto-form";
import { InterestPicker } from "@/components/profile/interest-picker";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/dashboard/settings");
  const [p, user, divisions] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { userId: v.id } }),
    db.user.findUniqueOrThrow({ where: { id: v.id } }),
    db.division.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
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
              initial={{ displayName: p.displayName, avatarUrl: p.avatarUrl ?? "", branch: p.branch ?? "", academicYear: p.academicYear ?? "", bio: p.bio ?? "", skills: parseList(p.skills), githubUrl: p.githubUrl ?? "", xUrl: p.xUrl ?? "", divisionId: p.divisionId ?? "", isPublic: p.isPublic }}
              fields={[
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

          <section className="card" aria-labelledby="s-pw">
            <h2 id="s-pw" style={{ fontSize: "1rem" }}>Password</h2>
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
          </section>
        </div>
      </div>
    </>
  );
}
