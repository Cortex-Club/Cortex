import type { Metadata } from "next";
import { db } from "@/lib/db";
import { AutoForm } from "@/components/ui/auto-form";
import { Section, SettingsHead, settingsViewer } from "../shared";

export const metadata: Metadata = { title: "Your data", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DataSettings() {
  const v = await settingsViewer("/dashboard/settings/data");
  const user = await db.user.findUniqueOrThrow({ where: { id: v.id }, select: { passwordHash: true, totpEnabledAt: true } });
  const hasPassword = !!user.passwordHash;
  return (
    <>
      <SettingsHead title="Your data" />
      <Section id="s-data" title="Download" desc="Everything CORTEX holds about you: profile, applications, registrations, writing, saves and progress.">
        <a className="btn sm" href="/api/me/export" download>Download my data (JSON)</a>
      </Section>
      <Section id="s-delete" title="Delete account" desc="Signs you out everywhere and erases your profile, contact details, applications, event registrations, saves, progress and team memberships. It cannot be undone.">
        <p className="small muted">Articles, comments and challenges you published stay up, credited to &ldquo;Deleted member&rdquo;, so other people&apos;s replies keep their context.</p>
        <details>
          <summary className="small">Delete my account</summary>
          <div className="stack" style={{ marginTop: 12 }}>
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
      </Section>
    </>
  );
}
