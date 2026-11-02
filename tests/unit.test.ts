import { describe, expect, it } from "vitest";
import { slugify, parseList, toList, excerptOf, readingMinutes } from "@/lib/utils";
import { canManageRoadmap, type Viewer } from "@/lib/auth";
import { serializeProfile } from "@/server/profiles";
import { rateLimit, rejectDuplicate } from "@/lib/rate-limit";
import { templates, esc } from "@/lib/email/templates";
import { DEFAULT_ROLES, PERMISSIONS } from "@/lib/permissions";
import { hasAdminAccess } from "@/lib/access";

const viewer = (over: Omit<Partial<Viewer>, "perms"> & { perms?: string[] } = {}): Viewer => ({
  id: "u1", email: "v@example.com", name: "V", slug: "v", avatarUrl: null, emailVerified: true, suspended: false, membership: "approved",
  roles: [], leadDivisionIds: [], isAdmin: false, isMember: false, isLead: false, ...over, perms: new Set(over.perms ?? []),
});

const profileRow = (over: Record<string, unknown> = {}) =>
  ({
    id: "p1", userId: "owner", slug: "owner", displayName: "Owner", avatarUrl: null, branch: "CSE", academicYear: "2nd year", bio: null, skills: '["python"]', interests: "[]", githubUrl: null, xUrl: null,
    contactEmail: "private@example.com", contactPhone: "123456", showEmail: true, showPhone: false, isPublic: true, divisionId: null, division: null,
    user: { id: "owner", membershipStatus: "approved", roles: [{ role: { key: "member" } }] }, ...over,
  }) as unknown as Parameters<typeof serializeProfile>[0];

describe("utils", () => {
  it("slugifies safely", () => {
    expect(slugify("Hello, World! — ML 101")).toBe("hello-world-ml-101");
    expect(slugify("   ")).toBe("item");
    expect(slugify("Ünïcode Tëxt")).toBe("unicode-text");
  });
  it("round-trips list columns and tolerates bad JSON", () => {
    expect(parseList(toList([" a ", "", "b"]))).toEqual(["a", "b"]);
    expect(parseList("not json")).toEqual([]);
    expect(parseList(null)).toEqual([]);
  });
  it("derives excerpts and reading time from markdown", () => {
    expect(excerptOf("# Title\n\nSome **bold** [link](http://x) text ```code``` more", 200)).toBe("Title Some bold link text more");
    expect(readingMinutes("word ".repeat(440))).toBe(2);
  });
});

describe("contact privacy serializer", () => {
  it("never includes contact for visitors or non-members", () => {
    expect(serializeProfile(profileRow(), null).contact).toBeUndefined();
    expect(serializeProfile(profileRow(), viewer({ isMember: false, perms: ["directory.view"] })).contact).toBeUndefined();
  });
  it("shows only the fields the owner enabled to approved members", () => {
    const m = viewer({ isMember: true, perms: ["member.contact_view"] });
    expect(serializeProfile(profileRow(), m).contact).toEqual({ email: "private@example.com" });
    expect(serializeProfile(profileRow({ showEmail: false, showPhone: true }), m).contact).toEqual({ phone: "123456" });
    expect(serializeProfile(profileRow({ showEmail: false }), m).contact).toBeUndefined();
  });
  it("requires the permission as well as membership", () => {
    expect(serializeProfile(profileRow(), viewer({ isMember: true, perms: [] })).contact).toBeUndefined();
  });
  it("lets owners see their own details", () => {
    const owner = viewer({ id: "owner", perms: [] });
    expect(serializeProfile(profileRow(), owner).contact).toEqual({ email: "private@example.com", phone: "123456" });
  });
  it("never leaks contact fields through other keys", () => {
    const json = JSON.stringify(serializeProfile(profileRow(), null));
    expect(json).not.toContain("private@example.com");
    expect(json).not.toContain("123456");
    expect(json).not.toContain("contactEmail");
  });
});

describe("roadmap scope", () => {
  it("admins manage everything; leads only their division", () => {
    const admin = viewer({ perms: ["roadmap.manage"] });
    const lead = viewer({ perms: ["roadmap.manage_division"], leadDivisionIds: ["d1"], isLead: true });
    const member = viewer({ perms: [] });
    expect(canManageRoadmap(admin, { divisionId: "d2" })).toBe(true);
    expect(canManageRoadmap(lead, { divisionId: "d1" })).toBe(true);
    expect(canManageRoadmap(lead, { divisionId: "d2" })).toBe(false);
    expect(canManageRoadmap(lead, { divisionId: null })).toBe(false);
    expect(canManageRoadmap(member, { divisionId: "d1" })).toBe(false);
    expect(canManageRoadmap(null, { divisionId: "d1" })).toBe(false);
  });
});

describe("permission model", () => {
  it("is cumulative and admin holds every permission", () => {
    const by = Object.fromEntries(DEFAULT_ROLES.map((r) => [r.key, new Set(r.permissions)]));
    for (const p of by.user) expect(by.member.has(p)).toBe(true);
    for (const p of by.member) expect(by.division_lead.has(p)).toBe(true);
    expect(by.admin.size).toBe(Object.keys(PERMISSIONS).length);
    expect(by.user.has("blog.create")).toBe(false);
    expect(by.member.has("blog.create")).toBe(true);
    expect(by.member.has("user.manage")).toBe(false);
    expect(by.division_lead.has("roadmap.manage")).toBe(false);
    expect(by.division_lead.has("roadmap.manage_division")).toBe(true);
    expect(by.president.has("role.assign")).toBe(true);
    expect(by.vice_president.has("event.manage")).toBe(true);
    expect(by.faculty_coordinator.has("settings.manage")).toBe(true);
    expect(by.treasurer.has("event.registrations.view")).toBe(true);
    expect(by.treasurer.has("event.registrations.manage")).toBe(true);
    expect(by.treasurer.has("event.manage")).toBe(false);
    expect(by.treasurer.has("role.assign")).toBe(false);
    expect(by.cortex_team_lead.has("roadmap.manage_division")).toBe(true);
    expect(by.cortex_team_lead.has("roadmap.manage")).toBe(false);
    expect(by.associate.has("team.collaborate")).toBe(true);
    expect(by.associate.has("user.manage")).toBe(false);
    expect(hasAdminAccess(viewer({ perms: ["event.registrations.view"] }))).toBe(true);
    expect(hasAdminAccess(viewer({ perms: ["event.registrations.manage"] }))).toBe(true);
    expect(hasAdminAccess(viewer({ perms: ["team.collaborate"] }))).toBe(false);
  });
});

describe("abuse controls", () => {
  it("rate limits and blocks duplicates", () => {
    const k = `t-${Math.random()}`;
    for (let i = 0; i < 3; i++) rateLimit(k, 3, 1000);
    expect(() => rateLimit(k, 3, 1000)).toThrow();
    const u = `u-${Math.random()}`;
    rejectDuplicate(u, "c", "same text");
    expect(() => rejectDuplicate(u, "c", "  SAME text ")).toThrow();
  });
});

describe("email templates", () => {
  it("escapes user-supplied content", () => {
    const r = templates.newQuestion({ name: "<b>x</b>", asker: "<script>alert(1)</script>", post: "A & B", excerpt: '"><img src=x onerror=1>', url: "https://example.com/p" });
    expect(r.html).not.toContain("<script>");
    expect(r.html).not.toContain("<img src=x");
    expect(r.html).toContain("&lt;script&gt;");
    expect(esc("a<b>&\"")).toBe("a&lt;b&gt;&amp;&quot;");
  });
  it("renders every template with a subject, html and text body", () => {
    const rendered = [
      templates.verifyEmail({ name: "A", url: "https://x/y" }),
      templates.resetPassword({ name: "A", url: "https://x/y" }),
      templates.applicationReceived({ name: "A" }),
      templates.applicationDecision({ name: "A", approved: true }),
      templates.applicationDecision({ name: "A", approved: false, note: "n" }),
      templates.newReply({ name: "A", replier: "B", post: "P", excerpt: "e", url: "https://x", what: "answer" }),
      templates.teamJoinRequest({ name: "A", requester: "B", team: "T", url: "https://x" }),
      templates.teamRequestDecision({ name: "A", team: "T", accepted: false, url: "https://x" }),
      templates.teamInvite({ name: "A", inviter: "B", team: "T", url: "https://x" }),
      templates.teamUpdate({ name: "A", team: "T", update: "u", url: "https://x" }),
      templates.announcement({ name: "A", title: "T", body: "para one\n\npara two" }),
      templates.moderationAction({ name: "A", subject: "Subject line", message: "m" }),
    ];
    for (const r of rendered) {
      expect(r.subject.length).toBeGreaterThan(3);
      expect(r.html).toContain("CORTEX");
      expect(r.text.length).toBeGreaterThan(10);
    }
  });
});
