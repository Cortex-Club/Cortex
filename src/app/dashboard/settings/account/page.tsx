import type { Metadata } from "next";
import { db } from "@/lib/db";
import { parseList } from "@/lib/utils";
import { AutoForm } from "@/components/ui/auto-form";
import { TwoFactor } from "@/components/profile/two-factor";
import { Act } from "@/components/ui/act";
import { Section, SettingsHead, settingsViewer } from "../shared";

export const metadata: Metadata = { title: "Account & security", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AccountSettings() {
  const v = await settingsViewer("/dashboard/settings/account");
  const [user, sessions] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: v.id }, select: { email: true, passwordHash: true, totpEnabledAt: true, recoveryCodes: true } }),
    db.session.count({ where: { userId: v.id, expiresAt: { gt: new Date() } } }),
  ]);
  const hasPassword = !!user.passwordHash;
  return (
    <>
      <SettingsHead title="Account & security">Signed in as {user.email}.</SettingsHead>
      <Section id="s-pw" title={hasPassword ? "Password" : "Set a password"} desc={hasPassword ? "Changing it signs out your other devices." : undefined}>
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
      </Section>
      <Section id="s-2fa" title="Two-factor login">
        <TwoFactor enabled={!!user.totpEnabledAt} hasPassword={hasPassword} codesLeft={parseList(user.recoveryCodes).length} />
      </Section>
      <Section id="s-sessions" title="Signed-in devices">
        <p className="muted small">You are signed in on {sessions} {sessions === 1 ? "device" : "devices"}, including this one.</p>
        {sessions > 1 && <Act url="/api/auth/logout-others" confirm="Sign out of every other device?">Sign out of other devices</Act>}
      </Section>
    </>
  );
}
