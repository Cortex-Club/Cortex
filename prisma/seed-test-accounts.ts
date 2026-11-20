/**
 * Local-only test accounts for checking the UI as different people (npm run db:seed:test-accounts):
 *   learner@cortex.test  a signed-up Learner
 *   member@cortex.test   an approved Community member with articles, answers and learning progress
 * Both use SEED_TEST_PASSWORD from .env. The admin comes from prisma/seed.ts (SEED_ADMIN_EMAIL).
 * Refuses to run against anything but a local database.
 */
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";

const host = (() => { try { return new URL(process.env.DATABASE_URL ?? "").hostname; } catch { return ""; } })();
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) throw new Error("Refusing: DATABASE_URL is not a local database.");
const password = process.env.SEED_TEST_PASSWORD ?? "";
if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) throw new Error("Set SEED_TEST_PASSWORD in .env (10+ characters with a letter and a number).");

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

async function account(email: string, slug: string, displayName: string, member: boolean) {
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await db.user.upsert({
    where: { email },
    update: { passwordHash, emailVerifiedAt: new Date(), accountStatus: "active", membershipStatus: member ? "approved" : "none" },
    create: {
      email, passwordHash, emailVerifiedAt: new Date(), membershipStatus: member ? "approved" : "none", createdAt: daysAgo(member ? 300 : 20),
      profile: { create: { slug, displayName, onboardedAt: new Date(), branch: "CSE", academicYear: member ? "3rd year" : "1st year",
        bio: member ? "Third-year student working on retrieval and small language models. I write about what breaks." : "First year, learning Python and the basics of ML.",
        skills: JSON.stringify(member ? ["Python", "PyTorch", "SQL"] : ["Python"]), interests: JSON.stringify(member ? ["NLP", "LLMs"] : ["Machine Learning"]),
        githubUrl: member ? "https://github.com/example" : null } } },
  });
  for (const key of member ? ["user", "member", "associate"] : ["user"]) {
    const role = await db.role.findUnique({ where: { key } });
    if (role && !(await db.userRole.findFirst({ where: { userId: user.id, roleId: role.id } }))) await db.userRole.create({ data: { userId: user.id, roleId: role.id } });
  }
  return user;
}

async function main() {
  await account("learner@cortex.test", "test-learner", "Riya Learner", false);
  const m = await account("member@cortex.test", "test-member", "Arjun Member", true);

  // Activity spread over the past months, so profiles, badges and the activity grid have something to show.
  const category = await db.category.findFirst();
  const articles = [
    ["test-member-rag-notes", "What broke when we added retrieval to a 7B model", 12],
    ["test-member-eval-sets", "Small eval sets that caught real regressions", 47],
    ["test-member-tokenizers", "Tokenizers are where multilingual models quietly fail", 118],
  ] as const;
  for (const [slug, title, age] of articles) {
    await db.post.upsert({ where: { slug }, update: {}, create: { slug, title, excerpt: "Notes from a semester of experiments.", content: `# ${title}\n\nNotes from a semester of experiments.`, status: "published", authorId: m.id, categoryId: category?.id ?? null, publishedAt: daysAgo(age), createdAt: daysAgo(age) } });
  }
  const other = await db.post.findFirst({ where: { status: "published", authorId: { not: m.id } } });
  if (other && !(await db.comment.count({ where: { authorId: m.id } }))) {
    for (const age of [3, 9, 26, 61]) await db.comment.create({ data: { postId: other.id, authorId: m.id, kind: "answer", body: "Worked for us after normalising the inputs first.", createdAt: daysAgo(age) } });
  }
  const topics = await db.roadmapTopic.findMany({ take: 8, select: { id: true } });
  for (const [i, t] of topics.entries()) await db.topicProgress.upsert({ where: { userId_topicId: { userId: m.id, topicId: t.id } }, update: {}, create: { userId: m.id, topicId: t.id, completedAt: daysAgo(4 + i * 11) } });

  console.log("Local test accounts ready: learner@cortex.test and member@cortex.test (password: SEED_TEST_PASSWORD).");
}

main().finally(() => db.$disconnect());
