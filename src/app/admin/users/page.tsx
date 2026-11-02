import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { AutoForm } from "@/components/ui/auto-form";
import { FilterForm, Pagination, fmtDate } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Users & roles" };

type SP = { q?: string; membership?: string; status?: string; role?: string; page?: string };

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const v = await getViewer();
  if (!v?.perms.has("user.manage")) notFound();
  const sp = await searchParams;
  const canRoles = v.perms.has("role.assign");
  const where: Prisma.UserWhereInput = {};
  if (sp.q) where.OR = [{ email: { contains: sp.q } }, { profile: { displayName: { contains: sp.q } } }];
  if (sp.membership) where.membershipStatus = sp.membership;
  if (sp.status) where.accountStatus = sp.status;
  if (sp.role) where.roles = { some: { role: { key: sp.role } } };
  const page = Math.max(1, Number(sp.page) || 1);
  const [rows, total, divisions] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 25, take: 25, include: { profile: true, roles: { include: { role: true, division: true } } } }),
    db.user.count({ where }),
    db.division.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Users &amp; roles</h1>
      <FilterForm action="/admin/users">
        <div className="field grow"><label htmlFor="q">Search</label><input id="q" name="q" className="input" defaultValue={sp.q} placeholder="Name or email" /></div>
        <div className="field"><label htmlFor="membership">Membership</label><select id="membership" name="membership" className="input" defaultValue={sp.membership ?? ""}><option value="">Any</option><option value="none">Not applied</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>
        <div className="field"><label htmlFor="role">Role</label><select id="role" name="role" className="input" defaultValue={sp.role ?? ""}><option value="">Any</option><option value="admin">Administrator</option><option value="division_lead">Division lead</option><option value="member">Member</option></select></div>
        <div className="field"><label htmlFor="status">Account</label><select id="status" name="status" className="input" defaultValue={sp.status ?? ""}><option value="">Any</option><option value="active">Active</option><option value="suspended">Suspended</option></select></div>
      </FilterForm>
      <p className="small muted">{total} account{total === 1 ? "" : "s"}</p>
      {rows.map((u) => (
        <details key={u.id} className="panel">
          <summary>
            <span>
              <b>{u.profile?.displayName}</b> <span className="muted small">{u.email}</span>{" "}
              {!u.emailVerifiedAt && <span className="chip">unverified</span>} {u.accountStatus === "suspended" && <span className="chip solid">suspended</span>}{" "}
              {u.roles.filter((r) => r.role.key !== "user").map((r) => <span key={r.id} className="chip on">{r.role.key === "division_lead" ? `lead · ${r.division?.name}` : r.role.name}</span>)}
            </span>
          </summary>
          <div className="inner stack">
            <div className="small muted">Joined {fmtDate(u.createdAt)} · membership: {u.membershipStatus}{u.lastLoginAt ? ` · last login ${fmtDate(u.lastLoginAt)}` : ""} · <Link href={`/members/${u.profile?.slug}`} className="link">public profile</Link></div>
            <div className="row">
              {u.id !== v.id && (u.accountStatus === "active"
                ? <Act url={`/api/admin/users/${u.id}/status`} body={{ action: "suspend" }} promptReason="Reason (emailed to the user):" className="btn sm danger">Suspend account</Act>
                : <Act url={`/api/admin/users/${u.id}/status`} body={{ action: "restore" }} className="btn sm">Restore account</Act>)}
              {u.membershipStatus === "approved" && v.perms.has("membership.review") && <Act url={`/api/admin/users/${u.id}/membership/revoke`} promptReason="Reason for revoking membership:" className="btn sm danger">Revoke membership</Act>}
            </div>
            {canRoles && (
              <div>
                <h4 style={{ fontSize: "0.7rem", letterSpacing: "0.18em" }} className="muted">Roles</h4>
                <div className="row" style={{ marginBottom: 12 }}>
                  {u.roles.filter((r) => ["admin", "division_lead"].includes(r.role.key)).map((r) => (
                    <span key={r.id} className="row" style={{ gap: 6 }}>
                      <span className="chip on">{r.role.key === "division_lead" ? `Lead · ${r.division?.name}` : r.role.name}</span>
                      {!(r.role.key === "admin" && u.id === v.id) && <Act url={`/api/admin/users/${u.id}/roles`} body={{ action: "revoke", role: r.role.key, divisionId: r.divisionId }} confirm="Revoke this role?" className="btn sm">Revoke</Act>}
                    </span>
                  ))}
                </div>
                <AutoForm
                  columns
                  url={`/api/admin/users/${u.id}/roles`}
                  submitLabel="Grant role"
                  extra={{ action: "grant" }}
                  successMessage="Role granted."
                  fields={[
                    { name: "role", label: "Role", type: "select", options: [{ value: "admin", label: "Administrator" }, { value: "division_lead", label: "Division lead" }], required: true },
                    { name: "divisionId", label: "Division (for lead)", type: "select", options: divisions.map((d) => ({ value: d.id, label: d.name })) },
                  ]}
                />
              </div>
            )}
          </div>
        </details>
      ))}
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / 25))} base="/admin/users" params={{ q: sp.q, membership: sp.membership, status: sp.status, role: sp.role }} />
    </div>
  );
}
