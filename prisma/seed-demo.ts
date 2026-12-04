/**
 * Local-only demo content so pages can be judged with realistic data (npm run db:seed:demo):
 * members with profiles, upcoming events, project teams and a few articles.
 * Safe to re-run (everything is upserted by slug/email). Refuses to run against anything but a local database.
 */
import { db } from "../src/lib/db";

const host = (() => { try { return new URL(process.env.DATABASE_URL ?? "").hostname; } catch { return ""; } })();
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) throw new Error("Refusing: DATABASE_URL is not a local database.");

const days = (n: number, h = 17) => { const d = new Date(Date.now() + n * 86_400_000); d.setHours(h, 0, 0, 0); return d; };
const j = (v: unknown) => JSON.stringify(v);

const PEOPLE: [string, string, string, string[], string[], string][] = [
  ["Aarav Mehta", "CSE", "3rd year", ["python", "pytorch", "sql"], ["nlp", "llms"], "Building small language models and writing about what breaks."],
  ["Diya Sharma", "IT", "2nd year", ["javascript", "react", "node"], ["web", "agents"], "Frontend person learning how agents use tools."],
  ["Kabir Singh", "CSE (AI/ML)", "4th year", ["pytorch", "cuda", "c++"], ["computer vision", "efficiency"], "Optimising vision models to run on cheap hardware."],
  ["Ananya Iyer", "ECE", "3rd year", ["python", "signal processing"], ["speech", "audio ml"], "Speech recognition for Indian languages."],
  ["Rohan Gupta", "CSE", "2nd year", ["go", "postgres", "docker"], ["backend", "systems"], "Likes databases more than is healthy."],
  ["Ishita Verma", "CSE (DS)", "3rd year", ["pandas", "scikit-learn", "tableau"], ["data science", "fairness"], "Turning messy campus data into honest charts."],
  ["Vihaan Kapoor", "ME", "2nd year", ["python", "ros"], ["robotics", "reinforcement learning"], "Teaching a robot arm to stop knocking things over."],
  ["Meera Nair", "CSE", "4th year", ["rust", "python", "kubernetes"], ["mlops", "infra"], "Deploying models without waking anyone at 3am."],
  ["Arjun Reddy", "IT", "3rd year", ["typescript", "next.js", "langchain"], ["rag", "search"], "Building retrieval that actually finds the right page."],
  ["Saanvi Joshi", "CSE (AI/ML)", "2nd year", ["python", "numpy"], ["maths for ml", "optimisation"], "Gradient descent, one derivation at a time."],
  ["Aditya Rao", "EEE", "3rd year", ["embedded c", "tinyml"], ["edge ai", "iot"], "Running neural nets on microcontrollers."],
  ["Nisha Patel", "CSE", "4th year", ["java", "spark", "kafka"], ["data engineering", "streaming"], "Pipelines, queues and the occasional backfill."],
];

const EVENTS = [
  { title: "Transformers from scratch: a hands-on workshop", category: "Workshop", d: 4, venue: "Lab 3, CSE Block", capacity: 60, featured: true,
    summary: "Build a tiny GPT in a notebook, one block at a time: tokens, attention, the training loop.", agenda: ["Tokens and embeddings", "Self-attention by hand", "Train a tiny model", "Q&A"] },
  { title: "Paper reading: Chinchilla scaling laws", category: "Reading group", d: 9, venue: "Seminar Hall 2", capacity: 40,
    summary: "We read and argue about compute-optimal training. Read the abstract before you come.", agenda: ["Context", "Walk-through", "Discussion"] },
  { title: "Inter-college hackathon kickoff", category: "Hackathon", d: 15, venue: "Main Auditorium", capacity: 200, featured: true,
    summary: "48 hours, teams of four, real-world AI challenges and industry mentors on site.", agenda: ["Opening", "Project briefs", "Team formation"] },
  { title: "Career talk: from intern to ML engineer", category: "Talk", d: 21, venue: "Online", capacity: null,
    summary: "An alumna on what interviews actually test, and the projects that got her hired.", agenda: ["Talk", "Live Q&A"] },
  { title: "Git and GitHub for your first open-source PR", category: "Workshop", d: 28, venue: "Lab 1, IT Block", capacity: 50,
    summary: "Fork, branch, commit, open a pull request, survive code review. Bring a laptop.", agenda: ["Git basics", "Your first PR", "Review etiquette"] },
  { title: "Project demo day: CORTEX teams present", category: "Showcase", d: 40, venue: "Seminar Hall 1", capacity: 120,
    summary: "Teams show what they built this term. Vote for the people's choice award.", agenda: ["Demos", "Judging", "Awards"] },
];

const TEAMS = [
  { name: "Driftwatch", objective: "Build a monitoring workflow that catches data drift before it quietly affects model quality.", status: "recruiting", skills: ["python", "statistics"], positions: 2, members: [0, 5], description: "Catching data drift before it quietly breaks a model." },
  { name: "Code-Mix Crew", objective: "Evaluate sentiment models on everyday Hindi-English code-mixed writing.", status: "recruiting", skills: ["pytorch", "nlp"], positions: 1, members: [3, 8, 9], description: "Sentiment for the way people actually type." },
  { name: "Pi Listener", objective: "Run offline keyword spotting on a low-power Raspberry Pi.", status: "active", skills: ["tinyml", "c"], positions: 0, members: [10, 6], description: "Offline keyword spotting on a ₹4,000 board." },
  { name: "NoteSearch", objective: "Retrieve lecture notes with answers grounded in exact source pages.", status: "completed", skills: ["typescript", "rag"], positions: 0, members: [8, 1, 7], description: "Ask your syllabus a question, get the page number." },
];

const POSTS = [
  { title: "Why your validation loss lies to you", cat: "machine-learning", by: 5, excerpt: "Leakage, shuffled time series and three other ways a good-looking curve hides a broken model." },
  { title: "Quantising a model for a microcontroller", cat: "deep-learning", by: 10, excerpt: "From 40 MB to 300 KB: what int8 costs you in accuracy, and how to win most of it back." },
  { title: "Building a RAG system that cites its sources", cat: "llms", by: 8, excerpt: "Chunking, re-ranking and the one prompt change that stopped hallucinated page numbers." },
  { title: "Agents are just loops with tools", cat: "agentic-ai", by: 1, excerpt: "Strip away the frameworks and an agent is a while-loop, a model and a list of functions." },
  { title: "Postgres indexes for people in a hurry", cat: "backend-and-systems", by: 4, excerpt: "B-tree, GIN, partial indexes: which one to reach for, and how to prove it helped." },
];

async function main() {
  const users: { id: string }[] = [];
  const memberRole = await db.role.findUnique({ where: { key: "member" } });
  for (const [i, [name, branch, year, skills, interests, bio]] of PEOPLE.entries()) {
    const slug = name.toLowerCase().replace(/[^a-z]+/g, "-");
    const email = `${slug}@demo.cortex.test`;
    const user = await db.user.upsert({
      where: { email },
      update: {},
      create: { email, emailVerifiedAt: new Date(), membershipStatus: "approved", createdAt: days(-200 + i * 9),
        profile: { create: { slug, displayName: name, branch, academicYear: year, bio, skills: j(skills), interests: j(interests), onboardedAt: new Date(),
          githubUrl: i % 3 === 0 ? `https://github.com/${slug}` : null } } },
    });
    if (memberRole && !(await db.userRole.findFirst({ where: { userId: user.id, roleId: memberRole.id } }))) await db.userRole.create({ data: { userId: user.id, roleId: memberRole.id } });
    users.push(user);
  }
  const admin = await db.user.findFirstOrThrow({ where: { email: { endsWith: "@cortex.test" } }, orderBy: { createdAt: "asc" } });

  for (const e of EVENTS) {
    const slug = e.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    await db.event.upsert({ where: { slug }, update: {}, create: {
      slug, title: e.title, category: e.category, summary: e.summary, description: e.summary, startsAt: days(e.d), endsAt: new Date(days(e.d).getTime() + 2 * 3_600_000),
      venue: e.venue, meetingUrl: e.venue === "Online" ? "https://meet.example.com/cortex" : null, agenda: j(e.agenda), capacity: e.capacity,
      published: true, featured: !!e.featured, showAttendeeCount: true, createdById: admin.id } });
  }

  for (const t of TEAMS) {
    const slug = t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const lead = users[t.members[0]];
    await db.team.upsert({ where: { slug }, update: {}, create: {
      slug, name: t.name, description: t.description, objective: t.objective, skills: j(t.skills), positions: t.positions,
      maxSize: t.members.length + t.positions, status: t.status, creatorId: lead.id,
      members: { create: t.members.map((m, k) => ({ userId: users[m].id, role: k === 0 ? "lead" : "member" })) } } });
  }

  const cats = Object.fromEntries((await db.category.findMany()).map((c) => [c.slug, c.id]));
  for (const [i, p] of POSTS.entries()) {
    const slug = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    await db.post.upsert({ where: { slug }, update: {}, create: {
      slug, title: p.title, excerpt: p.excerpt, content: `${p.excerpt}\n\nThis is demo content for local development.`, status: "published",
      authorId: users[p.by].id, categoryId: cats[p.cat] ?? null, publishedAt: days(-3 - i * 5) } });
  }
  console.log(`Demo content ready: ${PEOPLE.length} members, ${EVENTS.length} events, ${TEAMS.length} teams, ${POSTS.length} articles.`);
}

main().finally(() => db.$disconnect());
