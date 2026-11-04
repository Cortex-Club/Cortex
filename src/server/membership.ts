import { db } from "@/lib/db";
import { HttpError, grantRole, revokeRole } from "@/lib/auth";
import { sendTemplate } from "@/lib/email";
import { audit } from "@/lib/audit";
import { parseJson, parseList } from "@/lib/utils";

// Membership decision logic, shared by the admin router (which does its own permission check).
export async function decideApplication(actorId: string, applicationId: string, decision: "approve" | "reject", note?: string | null) {
  const app = await db.membershipApplication.findUnique({ where: { id: applicationId }, include: { user: { include: { profile: true } } } });
  if (!app) throw new HttpError(404, "Application not found.");
  if (app.status !== "pending") throw new HttpError(409, `This application was already ${app.status}.`);
  const approved = decision === "approve";

  await db.$transaction([
    db.membershipApplication.update({ where: { id: app.id }, data: { status: approved ? "approved" : "rejected", reviewerId: actorId, reviewNote: note ?? null, decidedAt: new Date() } }),
    db.user.update({ where: { id: app.userId }, data: { membershipStatus: approved ? "approved" : "rejected" } }),
    ...(approved && app.user.profile
      ? [
          db.profile.update({
            where: { id: app.user.profile.id },
            data: {
              branch: app.user.profile.branch ?? app.branch,
              academicYear: app.user.profile.academicYear ?? app.academicYear,
              githubUrl: app.user.profile.githubUrl ?? app.githubUrl,
              xUrl: app.user.profile.xUrl ?? app.xUrl,
              skills: parseList(app.user.profile.skills).length ? app.user.profile.skills : app.skills,
              interests: parseList(app.user.profile.interests).length ? app.user.profile.interests : app.interests,
              divisionId: app.user.profile.divisionId ?? app.preferredDivisionId,
            },
          }),
        ]
      : []),
  ]);
  if (approved) {
    await grantRole(app.userId, "member", { by: actorId }); // legacy capability role
    await grantRole(app.userId, "associate", { by: actorId });
  } else {
    await revokeRole(app.userId, "member");
    await revokeRole(app.userId, "associate");
  }

  await audit(actorId, approved ? "membership.approve" : "membership.reject", { type: "application", id: app.id }, { userId: app.userId, note: note ?? null });
  sendTemplate(app.user.email, "applicationDecision", { name: app.user.profile?.displayName ?? app.fullName, approved, note }, `app-decision:${app.id}`);
}

export const appAnswers = (raw: string) => parseJson<Record<string, string>>(raw, {});
