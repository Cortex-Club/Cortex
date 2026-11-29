import type { Metadata } from "next";
import { db } from "@/lib/db";
import { ACADEMIC_YEARS, BRANCHES, skillOptions } from "@/lib/constants";
import { parseList } from "@/lib/utils";
import { AutoForm } from "@/components/ui/auto-form";
import { InterestPicker } from "@/components/profile/interest-picker";
import { PhotoSettings } from "@/components/profile/photo-editor";
import { Section, SettingsHead, settingsViewer } from "../shared";

export const metadata: Metadata = { title: "Profile settings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ProfileSettings() {
  const v = await settingsViewer("/dashboard/settings/profile");
  const [p, divisions] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { userId: v.id } }),
    db.division.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const canPickDivision = v.isMember || v.isAdmin;
  return (
    <>
      <SettingsHead title="Profile">What people see on your public profile. Your login email is never shown.</SettingsHead>
      <Section id="s-photo" title="Profile photo" desc="Shown on your profile, member card, posts and comments. Upload your own or pick an illustrated avatar.">
        <PhotoSettings name={p.displayName} initial={p.avatarUrl ?? ""} />
      </Section>
      <Section id="s-profile" title="Public profile" desc={<>Shown at <a className="link" href={`/members/${p.slug}`}>/members/{p.slug}</a>.</>}>
        <AutoForm
          columns
          url="/api/me/profile"
          method="PATCH"
          submitLabel="Save profile"
          initial={{ username: p.slug, displayName: p.displayName, branch: p.branch ?? "", academicYear: p.academicYear ?? "", bio: p.bio ?? "", skills: parseList(p.skills), githubUrl: p.githubUrl ?? "", xUrl: p.xUrl ?? "", linkedinUrl: p.linkedinUrl ?? "", divisionId: p.divisionId ?? "", isPublic: p.isPublic }}
          fields={[
            { name: "username", label: "Username", required: true, autoComplete: "username", help: "3–30 lowercase letters, numbers or hyphens. Must be unique." },
            { name: "displayName", label: "Display name", required: true },
            { name: "branch", label: "Branch", type: "select", options: BRANCHES.map((b) => ({ value: b, label: b })) },
            { name: "academicYear", label: "Academic year", type: "select", options: ACADEMIC_YEARS.map((b) => ({ value: b, label: b })) },
            ...(canPickDivision ? [{ name: "divisionId", label: "Division", type: "select" as const, placeholder: "None", options: divisions.map((d) => ({ value: d.id, label: d.name })) }] : []),
            { name: "skills", label: "Skills", type: "tags", options: skillOptions(parseList(p.skills)), creatable: true, max: 20, placeholder: "Pick or type a skill" },
            { name: "githubUrl", label: "GitHub URL", type: "url", placeholder: "https://github.com/you" },
            { name: "xUrl", label: "X URL", type: "url", placeholder: "https://x.com/you" },
            { name: "linkedinUrl", label: "LinkedIn URL", type: "url", placeholder: "https://www.linkedin.com/in/you" },
            { name: "bio", label: "Short biography", type: "textarea", rows: 4, full: true },
            { name: "isPublic", label: "Show my profile in the public directory", help: "Community members are listed by default. Turn this off to hide your profile from search and the directory.", type: "checkbox", full: true },
          ]}
        />
      </Section>
      <Section id="s-interests" title="Technical interests" desc="Shown on your profile, and used to help people find others working on similar topics.">
        <InterestPicker initialInterests={parseList(p.interests)} />
      </Section>
    </>
  );
}
