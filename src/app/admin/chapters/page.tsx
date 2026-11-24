import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { ChapterManager } from "@/components/admin/chapter-manager";

export const metadata: Metadata = { title: "Chapters & batches" };
export const dynamic = "force-dynamic";

export default async function ChaptersPage() {
  const viewer = await getViewer();
  if (!viewer?.perms.has("site.manage")) notFound();
  const [chapters, users] = await Promise.all([
    db.chapter.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], include: { members: { where: { status: "active" }, orderBy: { joinedAt: "asc" }, include: { user: { select: { id: true, email: true, profile: { select: { displayName: true } } } } } } } }),
    db.user.findMany({ where: { emailVerifiedAt: { not: null }, accountStatus: "active", membershipStatus: { in: ["none", "approved"] } }, orderBy: { createdAt: "desc" }, take: 1000, select: { id: true, email: true, membershipStatus: true, profile: { select: { displayName: true } } } }),
  ]);
  // Login emails only for people who may also manage users (same rule as GET /api/admin/chapters).
  const showEmail = viewer.perms.has("user.manage");
  const mail = (e: string) => (showEmail ? e : "");
  const items = chapters.map((chapter) => ({ ...chapter, members: chapter.members.map((m) => ({ id: m.id, userId: m.user.id, name: m.user.profile?.displayName ?? (mail(m.user.email) || "Member"), email: mail(m.user.email), role: m.role, joinedAt: m.joinedAt.toISOString() })) }));
  const accounts = users.map((user) => ({ id: user.id, name: user.profile?.displayName ?? (mail(user.email) || "Learner"), email: mail(user.email), membershipStatus: user.membershipStatus }));
  return <div className="stack"><h1 style={{ fontSize: "1.6rem" }}>Chapters &amp; batches</h1><p className="small muted">Create community cohorts, appoint associates or chapter team leads, and retire old rosters without deleting accounts or membership history.</p><ChapterManager initialChapters={items} accounts={accounts} /></div>;
}
