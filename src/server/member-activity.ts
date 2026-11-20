import { db } from "@/lib/db";

/**
 * Public activity for a profile page: counts, a year of daily contributions and badges earned from them.
 * Callers must already have checked the profile may be shown (getMember). Everyone sees public work only: published
 * articles, visible discussion posts and accepted solutions to approved challenges. Learning progress and event
 * attendance are personal, so they count only when the owner looks at their own profile (`own`).
 */
export type Badge = { key: string; name: string; detail: string; icon: "pen" | "chat" | "trophy" | "path" | "calendar" | "team" };

const DAY = 86_400_000;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export async function memberActivity(slug: string, own: boolean) {
  const profile = await db.profile.findUnique({ where: { slug }, select: { userId: true, user: { select: { createdAt: true } } } });
  if (!profile) return null;
  const userId = profile.userId;
  const since = new Date(Date.now() - 371 * DAY); // 53 full weeks, so the grid's first column is complete
  const [posts, comments, topics, solved, events, teams] = await Promise.all([
    db.post.findMany({ where: { authorId: userId, status: "published" }, select: { publishedAt: true } }),
    db.comment.findMany({ where: { authorId: userId, status: "visible", post: { status: "published" } }, select: { createdAt: true, kind: true } }),
    own ? db.topicProgress.findMany({ where: { userId }, select: { completedAt: true } }) : Promise.resolve([]),
    db.problemSubmission.findMany({ where: { userId, status: "accepted", problem: { approval: "approved" } }, select: { updatedAt: true } }),
    own ? db.eventRegistration.count({ where: { userId, status: "confirmed", event: { startsAt: { lt: new Date() } } } }) : Promise.resolve(0),
    db.teamMember.count({ where: { userId, team: { status: { not: "archived" } } } }),
  ]);

  const days = new Map<string, number>();
  const add = (d: Date | null) => { if (d && d >= since) days.set(dayKey(d), (days.get(dayKey(d)) ?? 0) + 1); };
  posts.forEach((p) => add(p.publishedAt));
  comments.forEach((c) => add(c.createdAt));
  topics.forEach((t) => add(t.completedAt));
  solved.forEach((s) => add(s.updatedAt));

  const answers = comments.filter((c) => c.kind === "answer").length;
  const counts = { articles: posts.length, answers, discussions: comments.length, topics: topics.length, solved: solved.length, events, teams };
  return { counts, days, total: [...days.values()].reduce((a, b) => a + b, 0), joined: profile.user.createdAt, badges: badgesFor(counts) };
}

export function badgesFor(c: { articles: number; answers: number; topics: number; solved: number; events: number; teams: number }): Badge[] {
  const b: Badge[] = [];
  const writer = c.articles >= 20 ? "Prolific writer" : c.articles >= 5 ? "Writer" : c.articles >= 1 ? "First article" : null;
  if (writer) b.push({ key: "writer", name: writer, detail: `${c.articles} published ${c.articles === 1 ? "article" : "articles"}`, icon: "pen" });
  if (c.answers >= 10) b.push({ key: "helper", name: "Helper", detail: `${c.answers} answers to other people's questions`, icon: "chat" });
  if (c.solved >= 1) b.push({ key: "solver", name: "Problem solver", detail: `${c.solved} accepted Problem Lab ${c.solved === 1 ? "solution" : "solutions"}`, icon: "trophy" });
  if (c.topics >= 25) b.push({ key: "learner", name: "Roadmap runner", detail: `${c.topics} roadmap topics completed`, icon: "path" });
  if (c.events >= 5) b.push({ key: "events", name: "Regular", detail: `Attended ${c.events} CORTEX events`, icon: "calendar" });
  if (c.teams >= 1) b.push({ key: "team", name: "Team player", detail: `In ${c.teams} ${c.teams === 1 ? "team" : "teams"}`, icon: "team" });
  return b;
}

/** 53 weeks of cells ending today, Sunday first, with a 0–4 intensity level. */
export function activityGrid(days: Map<string, number>, today = new Date()) {
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const start = new Date(end.getTime() - (52 * 7 + end.getUTCDay()) * DAY);
  const cells: { date: string; n: number; level: number }[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += DAY) {
    const date = dayKey(new Date(t));
    cells.push({ date, n: days.get(date) ?? 0, level: 0 });
  }
  const max = Math.max(1, ...cells.map((c) => c.n)); // shade against the busiest day shown, not older ones
  for (const c of cells) c.level = c.n === 0 ? 0 : Math.min(4, Math.ceil((c.n / max) * 4));
  return cells;
}
