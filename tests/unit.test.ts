import { afterEach, describe, expect, it, vi } from "vitest";
import { appUrl, describeDevice, slugify, parseList, toList, excerptOf, readingMinutes, safePath } from "@/lib/utils";
import { authUrl, enabledProviders, pkceChallenge } from "@/lib/oauth";
import { decryptField, encryptField, safeEqual } from "@/lib/crypto";
import { canManageRoadmap, type Viewer } from "@/lib/auth";
import { serializeProfile } from "@/server/profiles";
import { profileSchema } from "@/server/profile-update";
import { clearLimit, rateLimit, refundLimit, rejectDuplicate } from "@/lib/rate-limit";
import { templates, esc } from "@/lib/email/templates";
import { DEFAULT_ROLES, PERMISSIONS } from "@/lib/permissions";
import { hasAdminAccess } from "@/lib/access";
import { LEADERSHIP_POSTS, titleRank } from "@/lib/leadership";
import { Hono } from "hono";
import { jsonLdString } from "@/components/seo/json-ld";
import { base32Decode, base32Encode, totpAt, verifyTotp } from "@/lib/totp";
import { z } from "zod";
import { checkAnswer } from "@/server/profile-update";
import { body, errorHandler, originGuard, type Env } from "@/server/core";
import { AVATAR_PRESETS } from "@/lib/avatars";
import { avatarSource, sniffImage, stripMetadata } from "@/server/media";
import sharp from "sharp";

import { databaseSsl } from "@/lib/db";
import { parseGitHubCalendar } from "@/server/github-contributions";

const viewer = (over: Omit<Partial<Viewer>, "perms"> & { perms?: string[] } = {}): Viewer => ({
  id: "u1", email: "v@example.com", name: "V", slug: "v", avatarUrl: null, emailVerified: true, suspended: false, membership: "approved",
  roles: [], leadDivisionIds: [], isAdmin: false, isMember: false, isLead: false, ...over, perms: new Set(over.perms ?? []),
});

const profileRow = (over: Record<string, unknown> = {}) =>
  ({
    id: "p1", userId: "owner", slug: "owner", displayName: "Owner", avatarUrl: null, branch: "CSE", academicYear: "2nd year", bio: null, skills: '["python"]', interests: "[]", githubUrl: null, xUrl: null, linkedinUrl: null,
    contactEmail: "private@example.com", contactPhone: "123456", showEmail: true, showPhone: false, isPublic: true, divisionId: null, division: null,
    user: { id: "owner", membershipStatus: "approved", roles: [{ role: { key: "member" } }] }, ...over,
  }) as unknown as Parameters<typeof serializeProfile>[0];

afterEach(() => vi.unstubAllEnvs());

describe("utils", () => {
  it("uses a safe canonical URL when APP_URL is invalid", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "not a URL");
    expect(appUrl()).toBe("https://www.cortexdce.club");
    vi.stubEnv("APP_URL", "http://example.com");
    expect(appUrl()).toBe("https://www.cortexdce.club");
    vi.stubEnv("APP_URL", "http://localhost:3000");
    vi.stubEnv("VERCEL", "1");
    expect(appUrl()).toBe("https://www.cortexdce.club");
    vi.stubEnv("VERCEL", "");
    expect(appUrl()).toBe("http://localhost:3000"); // a local production build (e2e)
  });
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
    expect(serializeProfile(profileRow(), viewer({ isMember: false, perms: ["profile.edit_own"] })).contact).toBeUndefined();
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
    for (const r of DEFAULT_ROLES.filter((r) => r.kind === "title")) expect(r.permissions).toHaveLength(0); // titles are names only
    expect(by.event_registrations.has("event.registrations.view")).toBe(true);
    expect(by.event_registrations.has("event.registrations.manage")).toBe(true);
    expect(by.event_registrations.has("event.manage")).toBe(false);
    expect(by.event_registrations.has("role.assign")).toBe(false);
    expect(by.cortex_team_lead.has("roadmap.manage_division")).toBe(true);
    expect(by.cortex_team_lead.has("roadmap.manage")).toBe(false);
    expect(by.associate.has("team.collaborate")).toBe(true);
    expect(by.associate.has("user.manage")).toBe(false);
    expect(hasAdminAccess(viewer({ perms: ["event.registrations.view"] }))).toBe(true);
    expect(hasAdminAccess(viewer({ perms: ["event.registrations.manage"] }))).toBe(true);
    expect(hasAdminAccess(viewer({ perms: ["team.collaborate"] }))).toBe(false);
    expect(hasAdminAccess(viewer({ perms: ["role.assign"] }))).toBe(true);
    expect(hasAdminAccess(viewer({ perms: [...by.division_lead] }))).toBe(false);
  });
});

describe("abuse controls", () => {
  it("rate limits and blocks duplicates", async () => {
    const k = `t-${Math.random()}`;
    for (let i = 0; i < 3; i++) await rateLimit(k, 3, 60_000);
    await expect(rateLimit(k, 3, 60_000)).rejects.toThrow();
    const u = `u-${Math.random()}`;
    rejectDuplicate(u, "c", "same text");
    expect(() => rejectDuplicate(u, "c", "  SAME text ")).toThrow();
  });
});

describe("bounded JSON request bodies", () => {
  const app = new Hono<Env>();
  app.onError(errorHandler);
  app.post("/", async (c) => c.json(await body(c, z.object({ name: z.string() }))));

  it("parses valid JSON and rejects invalid JSON", async () => {
    expect((await app.request("/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "CORTEX" }) })).status).toBe(200);
    expect((await app.request("/", { method: "POST", headers: { "content-type": "application/json" }, body: "{" })).status).toBe(400);
  });

  it("rejects JSON bodies above one mebibyte", async () => {
    const oversized = JSON.stringify({ name: "x".repeat(1024 * 1024) });
    const response = await app.request("/", { method: "POST", headers: { "content-type": "application/json" }, body: oversized });
    expect(response.status).toBe(413);
  });
});

describe("cross-site origin guard", () => {
  const app = new Hono<Env>();
  app.onError(errorHandler);
  app.use("*", originGuard);
  app.post("/", (c) => c.json({ ok: true }));
  const post = (origin?: string) => app.request("http://cortex.test/", { method: "POST", headers: { host: "cortex.test", ...(origin ? { origin } : {}) } });

  it("allows same-origin and origin-less requests, blocks foreign, null and malformed origins with 403", async () => {
    expect((await post("http://cortex.test")).status).toBe(200);
    expect((await post()).status).toBe(200);
    expect((await post("https://evil.example")).status).toBe(403);
    expect((await post("null")).status).toBe(403);
    expect((await post("::not a url")).status).toBe(403);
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

describe("titleRank", () => {
  it("orders posts as listed, case-insensitively, with unknown titles last", () => {
    const shuffled = ["DSA Lead", "junior vice president", "President", "Member", "Junior President", "Vice President"];
    expect(shuffled.sort((a, b) => titleRank(a) - titleRank(b))).toEqual(["President", "Vice President", "Junior President", "junior vice president", "DSA Lead", "Member"]);
    expect(titleRank("Lead, Division One")).toBe(LEADERSHIP_POSTS.length);
  });
});

describe("safePath", () => {
  it("keeps same-site paths and rejects everything that could leave the site", () => {
    expect(safePath("/dashboard?tab=1")).toBe("/dashboard?tab=1");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "dashboard", "/x{profileSlug}", "/a\u0000b", "", null, undefined]) expect(safePath(bad)).toBeNull();
  });
});

describe("oauth", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("offers a provider only when both its client id and secret are set", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "gid");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    vi.stubEnv("GITHUB_CLIENT_ID", "hid");
    vi.stubEnv("GITHUB_CLIENT_SECRET", "hsecret");
    expect(enabledProviders()).toEqual(["github"]);
    expect(() => authUrl("google", "s", "v")).toThrow();
  });

  it("builds an authorize URL with state, S256 PKCE and the callback on this site", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "gid");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "gsecret");
    vi.stubEnv("APP_URL", "http://localhost:3000");
    const verifier = "a".repeat(64);
    const u = new URL(authUrl("google", "the-state", verifier));
    expect(u.origin).toBe("https://accounts.google.com");
    expect(u.searchParams.get("state")).toBe("the-state");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("code_challenge")).toBe(pkceChallenge(verifier));
    expect(u.searchParams.get("code_challenge")).not.toContain(verifier);
    expect(u.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/auth/oauth/google/callback");
    expect(u.searchParams.has("client_secret")).toBe(false);
  });

  it("compares state in constant time", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("field encryption", () => {
  it("round-trips, randomises ciphertext, and rejects tampering", () => {
    const a = encryptField("+91 98765 43210");
    const b = encryptField("+91 98765 43210");
    expect(a).toMatch(/^enc:v1:/);
    expect(a).not.toBe(b); // random IV
    expect(a).not.toContain("98765");
    expect(decryptField(a)).toBe("+91 98765 43210");
    expect(decryptField(encryptField("enc:v1:not-really"))).toBe("enc:v1:not-really"); // input can't pose as ciphertext
    const i = a.length - 2;
    const tampered = a.slice(0, i) + (a[i] === "A" ? "B" : "A") + a.slice(i + 1);
    expect(() => decryptField(tampered)).toThrow();
  });

  it("passes legacy plaintext and empty values through", () => {
    expect(decryptField("plain old value")).toBe("plain old value");
    expect(decryptField(null)).toBeNull();
    expect(decryptField(undefined)).toBeUndefined();
    expect(decryptField(encryptField(""))).toBe("");
  });
});

describe("GitHub contribution calendar", () => {
  it("parses dated contribution levels and counts from the public calendar", () => {
    const cells = Array.from({ length: 210 }, (_, i) => {
      const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      const count = i % 8;
      return `<td id="day-${i}" class="ContributionCalendar-day" data-date="${date}" data-level="${i % 5}"></td><tool-tip for="day-${i}">${count} contributions on ${date}</tool-tip>`;
    }).join("");
    const calendar = parseGitHubCalendar(cells, "cortex-member");
    expect(calendar?.days).toHaveLength(210);
    expect(calendar?.days[0]).toMatchObject({ date: "2026-01-01", level: 0, contributions: 0 });
    expect(calendar?.total).toBe(Array.from({ length: 210 }, (_, i) => i % 8).reduce((a, b) => a + b, 0));
  });

  it("does not render a calendar when GitHub markup is incomplete", () => {
    expect(parseGitHubCalendar("<td class=\"unrelated\"></td>", "cortex-member")).toBeNull();
  });
});

describe("account lockout", () => {
  it("reserves atomically, refunds successes, and clears on demand", async () => {
    const k = `acct-${Math.random()}`;
    await rateLimit(k, 2, 60_000);
    await rateLimit(k, 2, 60_000);
    await expect(rateLimit(k, 2, 60_000)).rejects.toThrow(); // full: the next attempt is refused before any check
    await refundLimit(k); // a successful sign-in gives its slot back
    await rateLimit(k, 2, 60_000);
    await expect(rateLimit(k, 2, 60_000)).rejects.toThrow();
    await clearLimit(k); // password reset
    await rateLimit(k, 2, 60_000);
  });
});

describe("markdown images", () => {
  it("loads only uploaded /media images; outside images become links", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { Markdown } = await import("@/components/ui/markdown");
    const html = (md: string) => renderToStaticMarkup(createElement(Markdown, { children: md }));
    expect(html("![chart](/media/abc_1.png)")).toContain('<img src="/media/abc_1.png" alt="chart" loading="lazy"/>');
    const outside = html("![pixel](https://tracker.example/p.gif)");
    expect(outside).not.toContain("<img");
    expect(outside).toContain('href="https://tracker.example/p.gif"');
  });
});

describe("sign-in alert", () => {
  it("summarises the browser without echoing the raw header", () => {
    expect(describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36")).toBe("Chrome on Windows");
    expect(describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe("Safari on iOS");
    expect(describeDevice("<script>alert(1)</script>")).toBe("a browser on an unknown device");
    expect(templates.newSignIn({ name: "<b>x</b>", device: "Chrome on Windows", when: "today" }).html).not.toContain("<b>x</b>");
  });
});

describe("TOTP", () => {
  // RFC 6238 appendix B, SHA-1, secret "12345678901234567890"; the 6-digit code is the last 6 of the 8-digit vector.
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the RFC 6238 test vectors", () => {
    expect(totpAt(secret, Math.floor(59 / 30))).toBe("287082");
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe("081804");
    expect(totpAt(secret, Math.floor(1234567890 / 30))).toBe("005924");
    expect(base32Decode(secret).toString()).toBe("12345678901234567890");
  });
  it("accepts one step of drift, refuses replays and junk", () => {
    const now = 1234567890_000, step = Math.floor(now / 30_000);
    expect(verifyTotp(secret, totpAt(secret, step), null, now)).toBe(step);
    expect(verifyTotp(secret, totpAt(secret, step - 1), null, now)).toBe(step - 1);
    expect(verifyTotp(secret, totpAt(secret, step - 2), null, now)).toBeNull();
    expect(verifyTotp(secret, totpAt(secret, step), step, now)).toBeNull(); // already used
    expect(verifyTotp(secret, "12a456", null, now)).toBeNull();
  });
});

describe("structured data", () => {
  it("cannot be broken out of with a closing script tag", () => {
    const out = jsonLdString({ "@type": "Article", headline: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("<");
    expect(JSON.parse(out).headline).toBe("</script><script>alert(1)</script>");
    expect(JSON.parse(out)["@context"]).toBe("https://schema.org");
  });
});

describe("checkAnswer (admin-managed questions)", () => {
  const q = (type: string, extra: Partial<{ options: string; required: boolean; min: number | null; max: number | null }> = {}) =>
    ({ key: "k", label: "Q", type, options: "[]", required: false, min: null, max: null, ...extra });
  const opts = JSON.stringify(["A", "B", "C"]);

  it("enforces required and text length limits", () => {
    expect(checkAnswer(q("text", { required: true }), "  ")).toHaveProperty("error");
    expect(checkAnswer(q("text"), "")).toEqual({ value: "" });
    expect(checkAnswer(q("textarea", { min: 5 }), "abc")).toHaveProperty("error");
    expect(checkAnswer(q("textarea", { max: 3 }), "abcd")).toHaveProperty("error");
    expect(checkAnswer(q("text"), "x".repeat(2001))).toHaveProperty("error");
    expect(checkAnswer(q("textarea", { min: 2, max: 5 }), " abc ")).toEqual({ value: "abc" });
  });

  it("checks one-choice and many-choice answers against the options", () => {
    expect(checkAnswer(q("radio", { options: opts }), "B")).toEqual({ value: "B" });
    expect(checkAnswer(q("select", { options: opts }), "Z")).toHaveProperty("error");
    expect(checkAnswer(q("radio", { options: opts }), ["A"])).toHaveProperty("error");
    expect(checkAnswer(q("checkbox", { options: opts, max: 2 }), ["A", "C"])).toEqual({ value: "A, C" });
    expect(checkAnswer(q("checkbox", { options: opts, max: 2 }), ["A", "B", "C"])).toHaveProperty("error");
    expect(checkAnswer(q("checkbox", { options: opts, min: 2 }), ["A"])).toHaveProperty("error");
    expect(checkAnswer(q("checkbox", { options: opts }), ["A", "Z"])).toHaveProperty("error");
    expect(checkAnswer(q("checkbox", { options: opts, required: true }), [])).toHaveProperty("error");
  });

  it("validates numbers, emails, links, phones and dates", () => {
    expect(checkAnswer(q("number", { min: 1, max: 10 }), "11")).toHaveProperty("error");
    expect(checkAnswer(q("number"), "abc")).toHaveProperty("error");
    expect(checkAnswer(q("number", { min: 1, max: 10 }), "7")).toEqual({ value: "7" });
    expect(checkAnswer(q("email"), "a@b.co")).toEqual({ value: "a@b.co" });
    expect(checkAnswer(q("email"), "nope")).toHaveProperty("error");
    expect(checkAnswer(q("url"), "javascript:alert(1)")).toHaveProperty("error");
    expect(checkAnswer(q("url"), "https://github.com/x")).toEqual({ value: "https://github.com/x" });
    expect(checkAnswer(q("phone"), "+91 98765 43210")).toEqual({ value: "+91 98765 43210" });
    expect(checkAnswer(q("phone"), "12ab")).toHaveProperty("error");
    expect(checkAnswer(q("date"), "2026-11-20")).toEqual({ value: "2026-11-20" });
    expect(checkAnswer(q("date"), "20/11/2026")).toHaveProperty("error");
  });
});

describe("profile links", () => {
  const li = (linkedinUrl: string) => profileSchema.safeParse({ linkedinUrl });
  it("accepts a LinkedIn profile URL and clears an empty one", () => {
    expect(li("https://www.linkedin.com/in/someone").success).toBe(true);
    expect(li("").data?.linkedinUrl).toBeNull();
  });
  it("refuses other sites and plain http", () => {
    expect(li("https://evil.example/linkedin.com").success).toBe(false);
    expect(li("http://linkedin.com/in/someone").success).toBe(false);
  });
});

describe("profile photo values", () => {
  const photo = (avatarUrl: unknown) => profileSchema.safeParse({ avatarUrl }).success;
  it("accepts uploaded media, the exact preset avatars, and null", () => {
    expect(photo("/media/abcDEF123_-x.webp")).toBe(true);
    expect(AVATAR_PRESETS).toHaveLength(12);
    for (const p of AVATAR_PRESETS) expect(photo(p.src)).toBe(true);
    expect(photo(null)).toBe(true);
  });
  it("refuses any other path or URL, including look-alike SVGs", () => {
    for (const v of ["/avatars/a13.svg", "/avatars/a01.svg?x=1", "/avatars/../media/x.png", "/avatars/evil.svg", "/media/x.svg", "/media/../x.png",
      "https://lh3.googleusercontent.com/a/x", "//evil.example/a01.svg", "javascript:alert(1)", "", " /avatars/a01.svg"]) expect(photo(v), v).toBe(false);
  });
});

describe("provider photo import", () => {
  it("only fetches https from Google's and GitHub's avatar hosts", () => {
    expect(avatarSource("https://avatars.githubusercontent.com/u/9919?v=4")?.toString()).toBe("https://avatars.githubusercontent.com/u/9919?v=4&s=256");
    expect(avatarSource("https://lh3.googleusercontent.com/a/ACg8oc123=s96-c")?.toString()).toBe("https://lh3.googleusercontent.com/a/ACg8oc123=s256-c");
    expect(avatarSource("https://lh5.googleusercontent.com/a-/x")).not.toBeNull();
    for (const v of ["http://avatars.githubusercontent.com/u/1", "https://avatars.githubusercontent.com.evil.example/u/1", "https://evil.example/avatars.githubusercontent.com",
      "https://googleusercontent.com/a", "https://x.y.googleusercontent.com/a", "https://avatars.githubusercontent.com:8443/u/1", "https://user@avatars.githubusercontent.com/u/1",
      "https://127.0.0.1/a.png", "https://localhost/a.png", "file:///etc/passwd", "not a url"]) expect(avatarSource(v), v).toBeNull();
  });
  it("recognises images by their bytes, never SVG or HTML", () => {
    expect(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext).toBe("png");
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(sniffImage(Buffer.from("<!doctype html><title>x</title>"))).toBeNull();
  });
});

describe("database TLS", () => {
  it("never connects to a remote database in plain text, and verifies the certificate when a CA is set", () => {
    const host = "aws-0-ap-south-1.pooler.supabase.com";
    expect(databaseSsl(host, {})).toEqual({ rejectUnauthorized: false });
    const pem = "-----BEGIN CERTIFICATE-----\\nMIIB\\n-----END CERTIFICATE-----";
    expect(databaseSsl(host, { DATABASE_CA_CERT: pem })).toEqual({ rejectUnauthorized: true, ca: "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----" });
    expect(databaseSsl(host, { DATABASE_CA_CERT: "  " })).toEqual({ rejectUnauthorized: false });
  });
  it("keeps a local database plain and honours the explicit escape hatch", () => {
    for (const h of ["localhost", "127.0.0.1", "::1", "[::1]"]) expect(databaseSsl(h, { DATABASE_CA_CERT: "x" })).toBe(false);
    expect(databaseSsl("db.example.com", { DATABASE_SSL: "off" })).toBe(false);
  });
});

describe("uploaded photo metadata", () => {
  // A phone photo: GPS position and camera in EXIF, stored sideways with orientation 6 ("rotate 90° to view").
  const phonePhoto = (format: "jpeg" | "png" | "webp") =>
    sharp({ create: { width: 40, height: 20, channels: 3, background: "#c00" } })
      .withMetadata({ orientation: 6 }).withExif({ IFD0: { Make: "PhonePhone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "28/1 36/1 0/1" } })
      [format]().toBuffer();

  it("removes EXIF (GPS, camera) from JPEG, PNG and WebP and keeps the format", async () => {
    for (const [format, ext] of [["jpeg", "jpg"], ["png", "png"], ["webp", "webp"]] as const) {
      const raw = await phonePhoto(format);
      expect((await sharp(raw).metadata()).exif, `${ext} fixture has EXIF`).toBeTruthy();
      const out = await stripMetadata(raw, ext);
      const meta = await sharp(out).metadata();
      expect(meta.exif, ext).toBeUndefined();
      expect(meta.xmp, ext).toBeUndefined();
      expect(meta.format).toBe(format);
      expect(out.includes(Buffer.from("PhonePhone")), ext).toBe(false);
    }
  });
  it("turns a sideways phone photo upright before dropping its orientation flag", async () => {
    const meta = await sharp(await stripMetadata(await phonePhoto("jpeg"), "jpg")).metadata();
    expect([meta.width, meta.height]).toEqual([20, 40]);
    expect(meta.orientation).toBeUndefined();
  });
  it("refuses bytes that only look like an image", async () => {
    await expect(stripMetadata(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]), "png")).rejects.toMatchObject({ status: 415 });
  });
});

describe("IndexNow", () => {
  it("submits only sitemap entries modified since the cutoff, skipping ones without a date", async () => {
    const { changedSince } = await import("@/lib/indexnow");
    const now = Date.now();
    const urls = changedSince([
      { url: "a", lastModified: new Date(now - 1000) },
      { url: "b", lastModified: new Date(now - 10 * 60_000) },
      { url: "c" },
      { url: "d", lastModified: new Date(now - 1000).toISOString() },
    ], now - 2 * 60_000);
    expect(urls).toEqual(["a", "d"]);
  });
});
