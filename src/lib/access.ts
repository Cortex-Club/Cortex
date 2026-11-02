import type { Viewer } from "./auth";
import type { Permission } from "./permissions";

const ADMIN_PERMS: Permission[] = ["user.manage", "membership.review", "blog.moderate", "discussion.moderate", "resource.curate", "roadmap.manage", "problem.approve", "site.manage", "audit.view", "team.moderate", "settings.manage", "taxonomy.manage", "event.manage", "event.registrations.view", "event.registrations.manage"];

/** Does the viewer hold any administrative permission? (UI affordance only; every API re-checks.) */
export const hasAdminAccess = (v: Viewer | null) => !!v && ADMIN_PERMS.some((p) => v.perms.has(p));
