import type { Metadata } from "next";
import { db } from "@/lib/db";
import { AutoForm } from "@/components/ui/auto-form";
import { Section, SettingsHead, settingsViewer } from "../shared";

export const metadata: Metadata = { title: "Privacy settings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PrivacySettings() {
  const v = await settingsViewer("/dashboard/settings/privacy");
  const p = await db.profile.findUniqueOrThrow({ where: { userId: v.id } });
  return (
    <>
      <SettingsHead title="Privacy">Contact details are optional and private by default.</SettingsHead>
      <Section id="s-contact" title="Contact details" desc="Only approved CORTEX Community members can ever see these, and only the ones you switch on. They are never included in public pages, API responses, search or page source for anyone else.">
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
      </Section>
    </>
  );
}
