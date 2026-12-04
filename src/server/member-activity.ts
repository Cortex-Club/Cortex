import { db } from "@/lib/db";

export type Badge = { key: string; name: string; detail: string; icon: "pen" | "path" | "calendar" | "team" };

export async function memberActivity(slug: string, own: boolean) {
  const profile = await db.profile.findUnique({ where: { slug }, select: { userId: true, user: { select: { createdAt: true } } } });
  if (!profile) return null;
  const userId = profile.userId;
  const [articles, topics, events, teams] = await Promise.all([
    db.post.count({ where: { authorId: userId, status: "published" } }),
    own ? db.topicProgress.count({ where: { userId } }) : Promise.resolve(0),
    own ? db.eventRegistration.count({ where: { userId, status: "confirmed", event: { startsAt: { lt: new Date() } } } }) : Promise.resolve(0),
    db.teamMember.count({ where: { userId, team: { status: { not: "archived" } } } }),
  ]);
  const counts = { articles, topics, events, teams };
  return { counts, joined: profile.user.createdAt, badges: badgesFor(counts) };
}

function badgesFor(c: { articles: number; topics: number; events: number; teams: number }): Badge[] {
  const badges: Badge[] = [];
  const writer = c.articles >= 20 ? "Prolific writer" : c.articles >= 5 ? "Writer" : c.articles >= 1 ? "First article" : null;
  if (writer) badges.push({ key: "writer", name: writer, detail: `${c.articles} published ${c.articles === 1 ? "article" : "articles"}`, icon: "pen" });
  if (c.topics >= 25) badges.push({ key: "learner", name: "Roadmap runner", detail: `${c.topics} roadmap topics completed`, icon: "path" });
  if (c.events >= 5) badges.push({ key: "events", name: "Regular", detail: `Attended ${c.events} CORTEX events`, icon: "calendar" });
  if (c.teams >= 1) badges.push({ key: "team", name: "Team player", detail: `In ${c.teams} ${c.teams === 1 ? "team" : "teams"}`, icon: "team" });
  return badges;
}
