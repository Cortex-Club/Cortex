import { db } from "./db";

export type AuditAction =
  | "auth.register"
  | "auth.oauth_link"
  | "auth.oauth_unlink"
  | "account.export"
  | "account.delete"
  | "auth.2fa_enable"
  | "auth.2fa_disable"
  | "auth.2fa_recovery_codes"
  | "user.2fa_reset"
  | "user.verify_email"
  | "user.suspend"
  | "user.profile_edit"
  | "user.restore"
  | "role.grant"
  | "role.create"
  | "role.update"
  | "role.delete"
  | "role.revoke"
  | "division.lead_assign"
  | "division.lead_remove"
  | "division.create"
  | "division.update"
  | "division.delete"
  | "membership.approve"
  | "membership.reject"
  | "membership.revoke"
  | "membership.manual_add"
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
  | "team.moderate"
  | "announcement.create"
  | "email.send"
  | "announcement.update"
  | "announcement.delete"
  | "site.update"
  | "leadership.change"
  | "leadership.vacate"
  | "media.upload"
  | "application_field.change"
  | "event.create"
  | "event.update"
  | "event.archive"
  | "event.registration.cancel"
  | "chapter.create"
  | "chapter.update"
  | "chapter.member.add"
  | "chapter.member.remove";

export async function audit(actorId: string | null, action: AuditAction, target?: { type?: string; id?: string }, meta: Record<string, unknown> = {}) {
  try {
    await db.auditLog.create({
      data: { actorId, action, targetType: target?.type, targetId: target?.id, meta: JSON.stringify(meta) },
    });
  } catch (e) {
    console.error("[audit] failed to write log", action, e);
  }
}
