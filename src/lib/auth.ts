import { cache } from "react";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import type { Permission } from "./permissions";
import { ADMIN_ROLE_KEYS, DIVISION_LEAD_ROLE_KEYS } from "./permissions";

export const SESSION_COOKIE = "cortex_session";
const SESSION_DAYS = 30;

export type Viewer = {
  id: string;
  email: string;
  name: string;
  slug: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  suspended: boolean;
  membership: string;
  roles: string[];
  perms: Set<string>;
  leadDivisionIds: string[];
  isAdmin: boolean;
  isMember: boolean;
  isLead: boolean;
};

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export async function createSession(userId: string, userAgent?: string | null) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.session.create({ data: { userId, tokenHash: sha256(token), expiresAt, userAgent: userAgent?.slice(0, 200) } });
  return { token, expiresAt };
}

export const sessionCookieOptions = (expires: Date) => ({
  httpOnly: true,
  sameSite: "Lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  expires,
});

export async function destroySession(token: string) {
  await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
}

/** Re-authentication check: the session was created by a sign-in within the last `ms` (default 10 minutes). */
export async function sessionIsFresh(token: string | undefined | null, ms = 10 * 60_000) {
  const s = token ? await db.session.findUnique({ where: { tokenHash: sha256(token) }, select: { createdAt: true } }) : null;
  return !!s && Date.now() - s.createdAt.getTime() <= ms;
}

/**
 * Resolve the viewer (and their effective permissions) from a raw session token.
 * Permissions only apply to verified, non-suspended accounts: an unverified or suspended account behaves
 * like a visitor everywhere, no matter which roles it holds.
 */
export async function viewerFromToken(token: string | undefined | null): Promise<Viewer | null> {
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      user: {
        include: {
          profile: true,
          roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
        },
      },
    },
  });
  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  const u = session.user;
  const suspended = u.accountStatus !== "active";
  const verified = !!u.emailVerifiedAt;
  const effective = verified && !suspended;

  const perms = new Set<string>();
  const roles: string[] = [];
  const leadDivisionIds: string[] = [];
  for (const ur of u.roles) {
    roles.push(ur.role.key);
    if ((DIVISION_LEAD_ROLE_KEYS as readonly string[]).includes(ur.role.key) && ur.divisionId) leadDivisionIds.push(ur.divisionId);
    if (effective) for (const rp of ur.role.permissions) perms.add(rp.permission.key);
  }
  return {
    id: u.id,
    email: u.email,
    name: u.profile?.displayName ?? u.email.split("@")[0],
    slug: u.profile?.slug ?? "",
    avatarUrl: u.profile?.avatarUrl ?? null,
    emailVerified: verified,
    suspended,
    membership: u.membershipStatus,
    roles,
    perms,
    leadDivisionIds: effective ? leadDivisionIds : [],
    isAdmin: effective && ((ADMIN_ROLE_KEYS as readonly string[]).some((key) => roles.includes(key)) || perms.has("settings.manage")),
    isMember: effective && u.membershipStatus === "approved" && (roles.includes("member") || roles.includes("associate") || roles.includes("cortex_team_lead") || roles.includes("division_lead")),
    isLead: effective && leadDivisionIds.length > 0,
  };
}

/** For server components and server-side code. Cached per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const jar = await cookies();
  return viewerFromToken(jar.get(SESSION_COOKIE)?.value);
});

export const can = (v: Viewer | null | undefined, perm: Permission): boolean => !!v && v.perms.has(perm);

export function canManageRoadmap(v: Viewer | null | undefined, roadmap: { divisionId: string | null }): boolean {
  if (!v) return false;
  if (v.perms.has("roadmap.manage")) return true;
  return v.perms.has("roadmap.manage_division") && !!roadmap.divisionId && v.leadDivisionIds.includes(roadmap.divisionId);
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

/** Throws 401/403 unless the viewer holds the permission. Used by every protected endpoint. */
export function requirePerm(v: Viewer | null, perm: Permission): Viewer {
  if (!v) throw new HttpError(401, "Please sign in to continue.");
  if (v.suspended) throw new HttpError(403, "This account has been restricted.");
  if (!v.emailVerified) throw new HttpError(403, "Please verify your email address first.");
  if (!v.perms.has(perm)) throw new HttpError(403, "You do not have permission to do that.");
  return v;
}

export function requireUser(v: Viewer | null): Viewer {
  if (!v) throw new HttpError(401, "Please sign in to continue.");
  if (v.suspended) throw new HttpError(403, "This account has been restricted.");
  return v;
}

/** Assign a role (idempotent; handles the NULL-in-unique-index case for unscoped roles). */
export async function grantRole(userId: string, roleKey: string, opts: { divisionId?: string | null; by?: string | null } = {}) {
  const role = await db.role.findUnique({ where: { key: roleKey } });
  if (!role) throw new HttpError(400, `Unknown role: ${roleKey}`);
  const existing = await db.userRole.findFirst({ where: { userId, roleId: role.id, divisionId: opts.divisionId ?? null } });
  if (existing) return existing;
  return db.userRole.create({ data: { userId, roleId: role.id, divisionId: opts.divisionId ?? null, assignedById: opts.by ?? null } });
}

export async function revokeRole(userId: string, roleKey: string, divisionId?: string | null) {
  const role = await db.role.findUnique({ where: { key: roleKey } });
  if (!role) return;
  await db.userRole.deleteMany({
    where: { userId, roleId: role.id, ...(divisionId !== undefined ? { divisionId } : {}) },
  });
}
