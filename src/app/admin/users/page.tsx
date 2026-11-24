import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { AutoForm } from "@/components/ui/auto-form";
import { Avatar, FilterForm, Pagination, fmtDate } from "@/components/ui/misc";
import { ACADEMIC_YEARS, BRANCHES } from "@/lib/constants";
import { parseJson } from "@/lib/utils";

export const metadata: Metadata = { title: "Users & roles" };

/** Given by sign-up and membership decisions, never picked here. */
const AUTOMATIC = ["user", "member", "associate"];
const ORDER = ["president", "vice_president", "junior_president", "junior_vice_president", "faculty_coordinator", "treasurer", "admin", "event_registrations"];
const rank = (key: string) => (ORDER.includes(key) ? ORDER.indexOf(key) : ["cortex_team_lead", "division_lead"].includes(key) ? 1000 : 100);
const ACCESS_HINT: Record<string, string> = { admin: "everything", event_registrations: "attendee lists and registrations", cortex_team_lead: "their division (pick it below)", division_lead: "legacy" };

type SP = { q?: string; membership?: string; status?: string; role?: string; page?: string };

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const v = await getViewer();
  if (!v?.perms.has("user.manage")) notFound();
  const sp = await searchParams;
  const canRoles = v.perms.has("role.assign");
  const where: Prisma.UserWhereInput = {};
  // "@name" searches usernames only; plain text matches a username, a name or an email.
  const q = sp.q?.trim();
  const handle = q?.replace(/^@/, "").toLowerCase();
  if (q && handle) where.OR = q.startsWith("@") ? [{ profile: { slug: { contains: handle } } }] : [{ email: { contains: q, mode: "insensitive" } }, { profile: { displayName: { contains: q, mode: "insensitive" } } }, { profile: { slug: { contains: handle } } }];
  if (sp.membership) where.membershipStatus = sp.membership;
  if (sp.status) where.accountStatus = sp.status;
  if (sp.role) where.roles = { some: { role: { key: sp.role } } };
  const page = Math.max(1, Number(sp.page) || 1);
  const [rows, total, divisions, welcomeQs, allRoles] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 25, take: 25, include: { profile: true, roles: { include: { role: true, division: true } } } }),
    db.user.count({ where }),
    db.division.findMany({ orderBy: { sortOrder: "asc" } }),
    db.applicationField.findMany({ where: { form: "welcome" }, select: { key: true, label: true } }),
    db.role.findMany({ where: { key: { notIn: AUTOMATIC } }, orderBy: { name: "asc" }, select: { key: true, name: true, kind: true, isSystem: true } }),
  ]);
  // Two separate lists: titles (what someone is called, shown on their profile) and access levels (what they can do).
  const titles = allRoles.filter((r) => r.kind === "title").sort((a, b) => rank(a.key) - rank(b.key));
  const access = allRoles.filter((r) => r.kind === "access").sort((a, b) => rank(a.key) - rank(b.key));
  const shown = new Set(allRoles.map((r) => r.key));
  const accessLabel = (r: { key: string; name: string; isSystem: boolean }) => ACCESS_HINT[r.key] ? `${r.name} — ${ACCESS_HINT[r.key]}` : r.isSystem ? r.name : `${r.name} — set in Settings → Access levels`;
  const qLabel = new Map(welcomeQs.map((x) => [x.key, x.label]));
  const opts = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));
  return (
    <div className="stack">
      <header className="app-head">
        <h1>Users &amp; roles</h1>
        <p>Every account, its membership and what it can do.</p>
      </header>
      <details className="how"><summary>How accounts and roles work</summary><p>People create a Learner account at <Link href="/register" className="link">Sign up</Link> and apply during an open audition window. Select applicants only after their audition. Add an account directly as an Associate only when their selection has already been completed outside the application form. Officer roles require a verified, active account; Team Leads also need approved Community membership and a division.</p></details>
      <FilterForm action="/admin/users">
        <div className="field grow"><label htmlFor="q">Search</label><input id="q" name="q" className="input" defaultValue={sp.q} placeholder="Name, email or @username" /></div>
        <div className="field"><label htmlFor="membership">Membership</label><select id="membership" name="membership" className="input" defaultValue={sp.membership ?? ""}><option value="">Any</option><option value="none">Not applied</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>
        <div className="field"><label htmlFor="role">Title or access</label><select id="role" name="role" className="input" defaultValue={sp.role ?? ""}><option value="">Any</option><optgroup label="Titles">{titles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</optgroup><optgroup label="Access levels">{access.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}<option value="associate">Community member · Associate</option><option value="member">Community member (legacy)</option></optgroup></select></div>
        <div className="field"><label htmlFor="status">Account</label><select id="status" name="status" className="input" defaultValue={sp.status ?? ""}><option value="">Any</option><option value="active">Active</option><option value="suspended">Suspended</option></select></div>
      </FilterForm>
      <p className="small muted">{total} account{total === 1 ? "" : "s"}</p>
      {rows.map((u) => (
        <details key={u.id} className="panel">
          <summary>
            <span className="user-row">
              <Avatar name={u.profile?.displayName ?? "?"} src={u.profile?.avatarUrl} />
              <span className="user-row-main">
                <span className="user-name"><b>{u.profile?.displayName}</b> <span className="muted small">@{u.profile?.slug}</span></span>
                <span className="muted small user-email">{u.email}</span>
                <span className="small user-member">{u.membershipStatus === "approved" ? "Member" : u.membershipStatus === "pending" ? "Applied" : u.membershipStatus === "rejected" ? "Not selected" : "Learner"}</span>
                <span className="muted small user-seen">{u.lastLoginAt ? `Seen ${fmtDate(u.lastLoginAt)}` : "Never signed in"}</span>
                <span className="chips user-flags">
                  {!u.emailVerifiedAt && <span className="chip">unverified</span>}{u.accountStatus === "suspended" && <span className="chip solid">suspended</span>}{u.accountStatus === "deleted" && <span className="chip">deleted</span>}{u.totpEnabledAt && <span className="chip">2FA</span>}
                  {u.roles.filter((r) => r.role.key !== "user").map((r) => <span key={r.id} className="chip on">{["division_lead", "cortex_team_lead"].includes(r.role.key) ? `lead · ${r.division?.name}` : r.role.name}</span>)}
                </span>
              </span>
            </span>
          </summary>
          <div className="inner stack">
            <div className="small muted">Joined {fmtDate(u.createdAt)} · membership: {u.membershipStatus}{u.lastLoginAt ? ` · last login ${fmtDate(u.lastLoginAt)}` : ""} · <Link href={`/members/${u.profile?.slug}`} className="link">public profile</Link></div>
            <div className="row">
              {u.id !== v.id && u.accountStatus !== "deleted" && (u.accountStatus === "active"
                ? <Act url={`/api/admin/users/${u.id}/status`} body={{ action: "suspend" }} promptReason="Reason (emailed to the user):" className="btn sm danger">Suspend account</Act>
                : <Act url={`/api/admin/users/${u.id}/status`} body={{ action: "restore" }} className="btn sm">Restore account</Act>)}
              {u.totpEnabledAt && u.id !== v.id && v.perms.has("role.assign") && <Act url={`/api/admin/users/${u.id}/2fa/reset`} className="btn sm" confirm={`Turn off two-factor login for ${u.profile?.displayName ?? u.email}? Only do this after confirming who is asking. They will be signed out everywhere.`}>Reset two-factor login</Act>}
              {u.membershipStatus === "approved" && v.perms.has("membership.review") && <Act url={`/api/admin/users/${u.id}/membership/revoke`} promptReason="Reason for revoking membership:" className="btn sm danger">Remove Community membership</Act>}
              {u.membershipStatus === "none" && u.emailVerifiedAt && u.accountStatus === "active" && v.perms.has("membership.review") && <Act url={`/api/admin/users/${u.id}/membership/add`} className="btn sm primary" confirm={`Confirm ${u.profile?.displayName ?? u.email} has completed the audition and should be selected as a Community Associate?`}>Record selection: Add as Associate</Act>}
            </div>
            {u.profile && Object.keys(parseJson<Record<string, string>>(u.profile.onboardingAnswers, {})).length > 0 && (
              <dl className="answers small">
                {Object.entries(parseJson<Record<string, string>>(u.profile.onboardingAnswers, {})).map(([k, val]) => <div key={k}><dt className="muted">{qLabel.get(k) ?? k}</dt><dd>{val}</dd></div>)}
              </dl>
            )}
            {u.profile && (
              <details className="panel sub">
                <summary>Edit profile</summary>
                <div className="inner">
                  <AutoForm columns url={`/api/admin/users/${u.id}/profile`} method="PATCH" submitLabel="Save profile"
                    initial={{ username: u.profile.slug, displayName: u.profile.displayName, avatarUrl: u.profile.avatarUrl ?? "", branch: u.profile.branch ?? "", academicYear: u.profile.academicYear ?? "", githubUrl: u.profile.githubUrl ?? "", xUrl: u.profile.xUrl ?? "", linkedinUrl: u.profile.linkedinUrl ?? "", bio: u.profile.bio ?? "" }}
                    fields={[
                      { name: "username", label: "Username", required: true, help: "Unique. Changing it changes their profile link; homepage positions follow." },
                      { name: "displayName", label: "Display name", required: true },
                      { name: "avatarUrl", label: "Profile photo", type: "image" },
                      { name: "branch", label: "Branch", type: "select", options: opts(BRANCHES) },
                      { name: "academicYear", label: "Year", type: "select", options: opts(ACADEMIC_YEARS) },
                      { name: "githubUrl", label: "GitHub URL", type: "url" },
                      { name: "xUrl", label: "X URL", type: "url" },
                      { name: "linkedinUrl", label: "LinkedIn URL", type: "url" },
                      { name: "bio", label: "Bio", type: "textarea", rows: 3, full: true },
                    ]} />
                </div>
              </details>
            )}
            {canRoles && (
              <div className="stack">
                <div className="row" style={{ gap: 8 }}>
                  {u.roles.filter((r) => shown.has(r.role.key)).map((r) => (
                    <span key={r.id} className="row" style={{ gap: 6 }}>
                      <span className={`chip ${r.role.kind === "title" ? "solid" : "on"}`}>{r.role.kind === "title" ? "Title" : "Access"} · {["division_lead", "cortex_team_lead"].includes(r.role.key) ? `${r.role.name} · ${r.division?.name}` : r.role.name}</span>
                      {!(r.role.key === "admin" && u.id === v.id) && <Act url={`/api/admin/users/${u.id}/roles`} body={{ action: "revoke", role: r.role.key, divisionId: r.divisionId }} confirm={`Remove ${r.role.name}?`} className="btn sm">Remove</Act>}
                    </span>
                  ))}
                </div>
                <div className="grid c2">
                  <div>
                    <h4 style={{ fontSize: "0.7rem", letterSpacing: "0.18em" }} className="muted">Title</h4>
                    <p className="small muted">What they are called. Shown on their profile; gives no access.</p>
                    <AutoForm url={`/api/admin/users/${u.id}/roles`} submitLabel="Give title" extra={{ action: "grant" }} successMessage="Title given."
                      fields={[{ name: "role", label: "Title", type: "select", options: titles.map((r) => ({ value: r.key, label: r.name })), required: true }]} />
                  </div>
                  <div>
                    <h4 style={{ fontSize: "0.7rem", letterSpacing: "0.18em" }} className="muted">Access level</h4>
                    <p className="small muted">What they can do on the website. Not shown publicly.</p>
                    <AutoForm url={`/api/admin/users/${u.id}/roles`} submitLabel="Give access" extra={{ action: "grant" }} successMessage="Access given."
                      fields={[
                        { name: "role", label: "Access level", type: "select", options: access.map((r) => ({ value: r.key, label: accessLabel(r) })), required: true },
                        { name: "divisionId", label: "Division (team leads only)", type: "select", options: divisions.map((d) => ({ value: d.id, label: d.name })) },
                      ]} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </details>
      ))}
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / 25))} base="/admin/users" params={{ q: sp.q, membership: sp.membership, status: sp.status, role: sp.role }} />
    </div>
  );
}
