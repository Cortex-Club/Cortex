import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { AutoForm } from "@/components/ui/auto-form";
import { LiveFilters } from "@/components/ui/live-filters";
import { Avatar, Pagination, fmtDate } from "@/components/ui/misc";
import { ACADEMIC_YEARS, BRANCHES, skillOptions } from "@/lib/constants";
import { parseJson, parseList } from "@/lib/utils";
import { RoleEditor } from "./role-editor";
import { ApplicationAnswers } from "../applications/answers";

export const metadata: Metadata = { title: "Users & roles" };

/** Given by sign-up and membership decisions, never picked here. */
const AUTOMATIC = ["user", "member", "associate"];
const ORDER = ["president", "vice_president", "junior_president", "junior_vice_president", "faculty_coordinator", "treasurer", "admin", "event_registrations"];
const rank = (key: string) => (ORDER.includes(key) ? ORDER.indexOf(key) : ["cortex_team_lead", "division_lead"].includes(key) ? 1000 : 100);
const ACCESS_HINT: Record<string, string> = { admin: "Everything, including other people's access", event_registrations: "Attendee lists and registrations" };

type SP = { q?: string; membership?: string; role?: string; status?: string; page?: string };

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const v = await getViewer();
  if (!v?.perms.has("user.manage")) notFound();
  const { q: rawQ, membership, role, status, page: pageParam } = await searchParams;
  const canRoles = v.perms.has("role.assign");
  const can = { createTitle: v.perms.has("settings.manage"), createDivision: v.perms.has("site.manage"), membership: v.perms.has("membership.review") };
  // "@name" searches usernames only; plain text also accepts a full account ID, name or email.
  const q = rawQ?.trim();
  const handle = q?.replace(/^@/, "").toLowerCase();
  const where: Prisma.UserWhereInput = q && handle ? { OR: q.startsWith("@") ? [{ profile: { slug: { contains: handle } } }] : [{ id: q }, { email: { contains: q, mode: "insensitive" } }, { profile: { displayName: { contains: q, mode: "insensitive" } } }, { profile: { slug: { contains: handle } } }] } : {};
  if (membership) where.membershipStatus = membership;
  if (status) where.accountStatus = status;
  if (role) where.roles = { some: { role: { key: role } } };
  const page = Math.max(1, Number(pageParam) || 1);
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
  // Team lead is offered by the editor itself (with its division); the legacy division-lead role is not offered.
  const accessOptions = access.filter((r) => !["cortex_team_lead", "division_lead"].includes(r.key)).map((r) => ({ value: r.key, label: r.name, sub: ACCESS_HINT[r.key] ?? (r.isSystem ? undefined : "Custom: set in Settings → Access levels") }));
  const titleOptions = titles.map((r) => ({ value: r.key, label: r.name }));
  const divisionOptions = divisions.map((d) => ({ value: d.id, label: d.name }));
  const qLabel = new Map(welcomeQs.map((x) => [x.key, x.label]));
  // Join form answers, latest application per person on this page. Same permission as the Applications page.
  const canApps = v.perms.has("membership.review");
  const [apps, joinQs] = canApps ? await Promise.all([
    db.membershipApplication.findMany({ where: { userId: { in: rows.map((u) => u.id) } }, orderBy: { createdAt: "desc" } }),
    db.applicationField.findMany({ where: { form: { not: "welcome" } }, select: { key: true, label: true } }),
  ]) : [[], []];
  const appOf = new Map<string, (typeof apps)[number]>();
  for (const a of apps) if (!appOf.has(a.userId)) appOf.set(a.userId, a);
  const joinLabel = new Map(joinQs.map((x) => [x.key, x.label]));
  const divName = new Map(divisions.map((d) => [d.id, d.name]));
  const APP_STATUS: Record<string, string> = { pending: "waiting for a decision", approved: "selected", rejected: "not selected" };
  const opts = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));
  return (
    <div className="stack">
      <header className="app-head">
        <h1>Users &amp; roles</h1>
        <p>Every account, its membership and what it can do.</p>
      </header>
      <details className="how"><summary>How accounts and roles work</summary><p>People create a Learner account at <Link href="/register" className="link">Sign up</Link> and apply during an open audition window. You can assign roles to any active account, including an unverified one; its permissions stay inactive until email verification. Add an account directly as an Associate only after their selection has been completed outside the application form, and keep the account verified and active. Team Leads also need approved Community membership and a division.</p></details>
      <LiveFilters action="/admin/users" className="filter-bar">
        <div className="filter-search">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.6" /><path d="m16 16 4.4 4.4" /></svg>
          <label htmlFor="q" className="sr-only">Search accounts</label>
          <input id="q" name="q" type="search" className="input" autoComplete="off" spellCheck={false} defaultValue={q} placeholder="Start typing a name, email, @username or account ID" />
        </div>
        <div className="filter-selects">
          <div className="field"><label htmlFor="membership">Membership</label><select id="membership" name="membership" className="input" defaultValue={membership ?? ""}><option value="">Any</option><option value="none">Not applied</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>
          <div className="field"><label htmlFor="role">Title or access</label><select id="role" name="role" className="input" defaultValue={role ?? ""}><option value="">Any</option><optgroup label="Titles">{titles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</optgroup><optgroup label="Access levels">{access.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}<option value="associate">Community member · Associate</option><option value="member">Community member (legacy)</option></optgroup></select></div>
          <div className="field"><label htmlFor="status">Account</label><select id="status" name="status" className="input" defaultValue={status ?? ""}><option value="">Any</option><option value="active">Active</option><option value="suspended">Suspended</option></select></div>
          {(q || membership || role || status) && <button type="reset" className="btn sm filter-clear">Clear all</button>}
        </div>
        <button className="sr-only" type="submit">Search</button>
      </LiveFilters>
      <p className="small muted filter-count" aria-live="polite">{total === 0 ? "No accounts match" : `${total} account${total === 1 ? "" : "s"}`}{q ? <> for <b>“{q}”</b></> : null}</p>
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
            <div className="small muted">Joined {fmtDate(u.createdAt)} · membership: {u.membershipStatus}{u.lastLoginAt ? ` · last login ${fmtDate(u.lastLoginAt)}` : ""}</div>
            <div className="row">
              {u.profile && <Link href={`/members/${u.profile.slug}`} className="btn sm" target="_blank">Visit profile ↗</Link>}
              {u.id !== v.id && u.accountStatus !== "deleted" && (u.accountStatus === "active"
                ? <Act url={`/api/admin/users/${u.id}/status`} body={{ action: "suspend" }} promptReason="Reason (emailed to the user):" className="btn sm danger">Suspend account</Act>
                : <Act url={`/api/admin/users/${u.id}/status`} body={{ action: "restore" }} className="btn sm">Restore account</Act>)}
              {!u.emailVerifiedAt && u.accountStatus !== "deleted" && u.id !== v.id && v.perms.has("role.assign") && <Act url={`/api/admin/users/${u.id}/verify-email`} className="btn sm" confirm={`Mark ${u.email} as verified? Only do this if you know ${u.profile?.displayName ?? "this person"} owns that email.`}>Verify email</Act>}
              {u.totpEnabledAt && u.id !== v.id && v.perms.has("role.assign") && <Act url={`/api/admin/users/${u.id}/2fa/reset`} className="btn sm" confirm={`Turn off two-factor login for ${u.profile?.displayName ?? u.email}? Only do this after confirming who is asking. They will be signed out everywhere.`}>Reset two-factor login</Act>}
              {u.membershipStatus === "approved" && v.perms.has("membership.review") && <Act url={`/api/admin/users/${u.id}/membership/revoke`} promptReason="Reason for revoking membership:" className="btn sm danger">Remove Community membership</Act>}
              {u.membershipStatus === "none" && u.emailVerifiedAt && u.accountStatus === "active" && v.perms.has("membership.review") && <Act url={`/api/admin/users/${u.id}/membership/add`} className="btn sm primary" confirm={`Confirm ${u.profile?.displayName ?? u.email} has completed the audition and should be selected as a Community Associate?`}>Record selection: Add as Associate</Act>}
            </div>
            {u.profile && Object.keys(parseJson<Record<string, string>>(u.profile.onboardingAnswers, {})).length > 0 && (
              <dl className="answers small">
                {Object.entries(parseJson<Record<string, string>>(u.profile.onboardingAnswers, {})).map(([k, val]) => <div key={k}><dt className="muted">{qLabel.get(k) ?? k}</dt><dd>{val}</dd></div>)}
              </dl>
            )}
            {appOf.has(u.id) && (() => { const a = appOf.get(u.id)!; return (
              <details className="panel sub">
                <summary>Join form answers · applied {fmtDate(a.createdAt)}, {APP_STATUS[a.status] ?? a.status}</summary>
                <div className="inner">
                  <p className="small muted" style={{ margin: 0 }}>{a.fullName} · {a.branch} · {a.academicYear}{a.collegeEmail ? ` · college: ${a.collegeEmail}` : ""}</p>
                  <ApplicationAnswers a={a} division={divName} label={joinLabel} />
                </div>
              </details>
            ); })()}
            {u.profile && (
              <details className="panel sub">
                <summary>Edit profile</summary>
                <div className="inner">
                  <AutoForm columns url={`/api/admin/users/${u.id}/profile`} method="PATCH" submitLabel="Save profile"
                    initial={{ username: u.profile.slug, displayName: u.profile.displayName, avatarUrl: u.profile.avatarUrl ?? "", branch: u.profile.branch ?? "", academicYear: u.profile.academicYear ?? "", skills: parseList(u.profile.skills), githubUrl: u.profile.githubUrl ?? "", xUrl: u.profile.xUrl ?? "", linkedinUrl: u.profile.linkedinUrl ?? "", bio: u.profile.bio ?? "" }}
                    fields={[
                      { name: "username", label: "Username", required: true, help: "Unique. Changing it changes their profile link; homepage positions follow." },
                      { name: "displayName", label: "Display name", required: true },
                      { name: "branch", label: "Branch", type: "select", options: opts(BRANCHES) },
                      { name: "academicYear", label: "Year", type: "select", options: opts(ACADEMIC_YEARS) },
                      { name: "githubUrl", label: "GitHub URL", type: "url" },
                      { name: "linkedinUrl", label: "LinkedIn URL", type: "url" },
                      { name: "avatarUrl", label: "Profile photo", type: "image" },
                      { name: "xUrl", label: "X URL", type: "url" },
                      { name: "skills", label: "Skills", type: "tags", options: skillOptions(parseList(u.profile.skills)), creatable: true, max: 20, placeholder: "Pick or type a skill", full: true, help: "Choose from the list or type your own and press Enter." },
                      { name: "bio", label: "Bio", type: "textarea", rows: 3, full: true },
                    ]} />
                </div>
              </details>
            )}
            {canRoles && (
              <div className="stack">
                <h4 className="muted" style={{ margin: 0 }}>Title and access</h4>
                {/* The dropdowns show one title and one access level. Anyone holding more (an older double title, or
                    admin plus another level) gets the full list too, so the extra ones can still be seen and removed. */}
                {(u.roles.filter((r) => r.role.kind === "title" && shown.has(r.role.key)).length > 1 || u.roles.filter((r) => r.role.kind === "access" && shown.has(r.role.key)).length > 1) && <div className="row" style={{ gap: 8 }}>
                  <span className="small muted">Also held:</span>
                  {u.roles.filter((r) => shown.has(r.role.key)).map((r) => (
                    <span key={r.id} className="row" style={{ gap: 6 }}>
                      <span className={`chip ${r.role.kind === "title" ? "solid" : "on"}`}>{r.role.kind === "title" ? "Title" : "Access"} · {["division_lead", "cortex_team_lead"].includes(r.role.key) ? `${r.role.name} · ${r.division?.name}` : r.role.name}</span>
                      {!(r.role.key === "admin" && u.id === v.id) && <Act url={`/api/admin/users/${u.id}/roles`} body={{ action: "revoke", role: r.role.key, divisionId: r.divisionId }} confirm={`Remove ${r.role.name}?`} className="btn sm">Remove</Act>}
                    </span>
                  ))}
                </div>}
                <RoleEditor userId={u.id} name={u.profile?.displayName ?? u.email} membership={u.membershipStatus} can={can} profileDivision={u.profile?.divisionId ?? null}
                  held={u.roles.filter((r) => shown.has(r.role.key)).map((r) => ({ key: r.role.key, kind: r.role.kind, divisionId: r.divisionId }))}
                  titles={titleOptions} access={accessOptions} divisions={divisionOptions} />
              </div>
            )}
          </div>
        </details>
      ))}
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / 25))} base="/admin/users" params={{ q, membership, role, status }} />
    </div>
  );
}
