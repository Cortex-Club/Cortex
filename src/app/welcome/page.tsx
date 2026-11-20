import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseList, safePath } from "@/lib/utils";
import { PageHead } from "@/components/ui/page-head";
import { WelcomeForm } from "@/components/profile/welcome-form";

export const metadata: Metadata = { title: "Welcome", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safePath((await searchParams).next) ?? "/dashboard";
  const v = await getViewer();
  if (!v) redirect(`/login?next=${encodeURIComponent(`/welcome?next=${next}`)}`);
  const [p, questions] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { userId: v.id } }),
    db.applicationField.findMany({ where: { form: "welcome", active: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  if (p.onboardedAt) redirect(next);
  return (
    <>
      <PageHead eyebrow="Welcome to CORTEX" title={`Set up your profile, ${v.name.split(" ")[0]}`}>
        Pick a username and tell us a little about yourself. It takes a minute, and you can change all of it later in Settings.
      </PageHead>
      <div className="container" style={{ paddingBottom: 96, maxWidth: 820 }}>
        <WelcomeForm
          next={next}
          initial={{ username: p.slug, displayName: p.displayName, avatarUrl: p.avatarUrl ?? "", branch: p.branch ?? "", academicYear: p.academicYear ?? "", githubUrl: p.githubUrl ?? "", skills: parseList(p.skills).join(", "), interests: parseList(p.interests) }}
          questions={questions.map((q) => ({ key: q.key, label: q.label, help: q.help, type: q.type, options: parseList(q.options), required: q.required, min: q.min, max: q.max }))}
        />
      </div>
    </>
  );
}
