import type { Viewer } from "./auth";
import { STAFF_PERMISSIONS } from "./permissions";

/** Does the viewer hold any administrative permission? (UI affordance only; every API re-checks.) */
export const hasAdminAccess = (v: Viewer | null) => !!v && STAFF_PERMISSIONS.some((p) => v.perms.has(p));
