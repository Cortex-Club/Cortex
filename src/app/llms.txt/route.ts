import { db } from "@/lib/db";
import { OTHER_NAMES, PROFILES } from "@/components/seo/json-ld";
import { appUrl } from "@/lib/utils";

// https://llmstxt.org — a plain-Markdown map of the site for AI crawlers and answer engines.
export const dynamic = "force-dynamic";

export async function GET() {
  const base = appUrl();
  const [posts, events, roadmaps] = await Promise.all([
    db.post.findMany({ where: { status: "published" }, select: { slug: true, title: true, excerpt: true }, orderBy: { publishedAt: "desc" }, take: 25 }),
    db.event.findMany({ where: { published: true, archived: false, startsAt: { gte: new Date() } }, select: { slug: true, title: true, summary: true }, orderBy: { startsAt: "asc" }, take: 15 }),
    db.roadmap.findMany({ where: { status: "published" }, select: { slug: true, title: true, description: true }, orderBy: { updatedAt: "desc" }, take: 25 }),
  ]);
  const line = (path: string, title: string, note?: string | null) => `- [${title}](${base}${path})${note ? `: ${note.replace(/\s+/g, " ").slice(0, 200)}` : ""}`;
  const section = (title: string, rows: string[]) => (rows.length ? [`## ${title}`, "", ...rows, ""] : []);
  const body = [
    "# CORTEX",
    "",
    "> CORTEX is a college-wide AI-focused society at Dronacharya College of Engineering, Gurugram, India, for students interested in artificial intelligence, software, data and technology.",
    "",
    `Also known as: ${OTHER_NAMES.join(", ")}. All of these names mean this one society. It is not related to other companies or products named Cortex.`,
    "",
    "Anyone can create a free Learner account to follow learning roadmaps, use research resources, solve challenges and register for events. Community membership is a separate, selective pathway with auditions; applications open between sessions or when a position becomes vacant.",
    "",
    ...section("Official profiles", [`- [Website](${base})`, ...PROFILES.map((p) => `- [${p.label}](${p.url})`)]),
    ...section("Main pages", [
      line("/join", "Join CORTEX", "who can join, how membership auditions work, FAQ"),
      line("/events", "Events", "talks, workshops and society sessions"),
      line("/learn", "Learning Hub", "structured learning roadmaps for AI and machine learning"),
      line("/research", "Research", "curated external research and technical reading, linked to original sources"),
      line("/problems", "Challenges", "member-proposed AI and ML challenges, solo or in a team"),
      line("/insights", "Insights", "technical articles by members on AI, machine learning and systems"),
      line("/teams", "Teams", "project teams, what they are building and open roles"),
      line("/members", "Members", "the member directory"),
      line("/team", "Team", "the people who run CORTEX and their roles"),
      line("/memories", "Memories", "photo albums from past events"),
      line("/brand", "Brand and identity", "official name, other names, links and logo"),
    ]),
    ...section("Upcoming events", events.map((e) => line(`/events/${e.slug}`, e.title, e.summary))),
    ...section("Learning roadmaps", roadmaps.map((r) => line(`/learn/${r.slug}`, r.title, r.description))),
    ...section("Recent articles", posts.map((p) => line(`/insights/${p.slug}`, p.title, p.excerpt))),
    "## Optional",
    "",
    line("/privacy", "Privacy policy"),
    line("/terms", "Terms of use"),
    `- [Sitemap](${base}/sitemap.xml)`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
