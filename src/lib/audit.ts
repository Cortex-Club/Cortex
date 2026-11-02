import { db } from "./db";

export type AuditAction =
  | "auth.register"
  | "user.suspend"
  | "user.restore"
  | "role.grant"
  | "role.revoke"
  | "division.lead_assign"
  | "division.lead_remove"
  | "division.update"
  | "membership.approve"
  | "membership.reject"
  | "membership.revoke"
  | "post.remove"
  | "post.restore"
  | "post.feature"
  | "comment.hide"
  | "comment.remove"
  | "comment.restore"
  | "report.resolve"
  | "taxonomy.change"
  | "resource.create"
  | "resource.update"
  | "resource.delete"
  | "roadmap.create"
  | "roadmap.update"
  | "roadmap.publish"
  | "roadmap.archive"
  | "problem.approve"
  | "problem.reject"
  | "problem.stage"
  | "submission.review"
  | "team.moderate"
  | "announcement.create"
  | "announcement.update"
  | "announcement.delete"
  | "site.update"
  | "leadership.change"
  | "media.upload"
  | "application_field.change";

export async function audit(actorId: string | null, action: AuditAction, target?: { type?: string; id?: string }, meta: Record<string, unknown> = {}) {
  try {
    await db.auditLog.create({
      data: { actorId, action, targetType: target?.type, targetId: target?.id, meta: JSON.stringify(meta) },
    });
  } catch (e) {
    console.error("[audit] failed to write log", action, e);
  }
}
