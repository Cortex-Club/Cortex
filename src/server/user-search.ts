import type { Prisma } from "@/generated/prisma/client";

/**
 * Admin account filters, shared by /admin/users and GET /api/admin/users so the list and its suggestions agree.
 * "@name" searches usernames only; plain text also matches a full account ID, name or email.
 */
export function userSearchWhere(f: { q?: string; membership?: string; status?: string; role?: string }): Prisma.UserWhereInput {
  const q = f.q?.trim();
  const handle = q?.replace(/^@/, "").toLowerCase();
  const where: Prisma.UserWhereInput = q && handle ? { OR: q.startsWith("@") ? [{ profile: { slug: { contains: handle } } }] : [{ id: q }, { email: { contains: q, mode: "insensitive" } }, { profile: { displayName: { contains: q, mode: "insensitive" } } }, { profile: { slug: { contains: handle } } }] } : {};
  if (f.membership) where.membershipStatus = f.membership;
  if (f.status) where.accountStatus = f.status;
  if (f.role) where.roles = { some: { role: { key: f.role } } };
  return where;
}
