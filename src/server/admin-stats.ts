import type { Viewer } from "@/lib/auth";
import { db } from "@/lib/db";

export type StatTile = { label: string; n: number; href: string; urgent: boolean };

/**
 * The work an officer can act on, counted only for the permissions they hold. Shared by the admin home and the
 * "Your responsibilities" panel on the dashboard. Empty when the viewer has no administrative permission.
 */
export async function adminTiles(v: Viewer): Promise<StatTile[]> {
  const can = (p: string) => v.perms.has(p);
  const count = (perm: string, q: () => Promise<number>) => (can(perm) ? q() : Promise.resolve(null));
  const [pending, reports, problems, failed, users, members, posts, teams, events, registrations] = await Promise.all([
    count("membership.review", () => db.membershipApplication.count({ where: { status: "pending" } })),
    count("discussion.moderate", () => db.report.count({ where: { status: "open" } })),
    count("problem.approve", () => db.problem.count({ where: { approval: "pending" } })),
    count("settings.manage", () => db.emailOutbox.count({ where: { status: "failed" } })),
    count("user.manage", () => db.user.count()),
    count("user.manage", () => db.user.count({ where: { membershipStatus: "approved" } })),
    count("blog.moderate", () => db.post.count({ where: { status: "published" } })),
    count("team.moderate", () => db.team.count({ where: { status: { not: "archived" } } })),
    count("event.manage", () => db.event.count({ where: { published: true, archived: false, startsAt: { gte: new Date() } } })),
    count("event.registrations.view", () => db.eventRegistration.count({ where: { status: "confirmed", event: { archived: false } } })),
  ]);
  const tiles: [string, number | null, string, boolean][] = [
    ["Pending applications", pending, "/admin/applications", true],
    ["Open reports", reports, "/admin/moderation", true],
    ["Challenges awaiting approval", problems, "/admin/problems", true],
    ["Failed emails", failed, "/admin/settings", true],
    ["Accounts", users, "/admin/users", false],
    ["Community members", members, "/admin/users?membership=approved", false],
    ["Published articles", posts, "/admin/moderation", false],
    ["Active teams", teams, "/admin/teams", false],
    ["Upcoming events", events, "/admin/events", false],
    ["Confirmed registrations", registrations, "/admin/events", false],
  ];
  return tiles.filter((t): t is [string, number, string, boolean] => t[1] !== null).map(([label, n, href, urgent]) => ({ label, n, href, urgent }));
}
