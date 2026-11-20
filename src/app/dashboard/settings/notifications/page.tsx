import type { Metadata } from "next";
import { db } from "@/lib/db";
import { DEFAULT_EMAIL_PREFS } from "@/lib/constants";
import { parseJson } from "@/lib/utils";
import { AutoForm } from "@/components/ui/auto-form";
import { Section, SettingsHead, settingsViewer } from "../shared";

export const metadata: Metadata = { title: "Notification settings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function NotificationSettings() {
  const v = await settingsViewer("/dashboard/settings/notifications");
  const user = await db.user.findUniqueOrThrow({ where: { id: v.id }, select: { emailPrefs: true } });
  const prefs = { ...DEFAULT_EMAIL_PREFS, ...parseJson<Partial<typeof DEFAULT_EMAIL_PREFS>>(user.emailPrefs, {}) };
  return (
    <>
      <SettingsHead title="Notifications" />
      <Section id="s-mail" title="Email" desc="Account security and membership decisions are always emailed. Everything else is optional.">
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
      </Section>
    </>
  );
}
