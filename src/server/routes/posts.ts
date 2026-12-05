import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/auth";
import { excerptOf, slugify, uniqueSlug } from "@/lib/utils";
import { notifyUser } from "@/lib/email";
import { appUrl } from "@/lib/utils";
import { rateLimit, rejectDuplicate } from "@/lib/rate-limit";
import { body, clientIp, need, needUser, ok, router, viewerOf } from "../core";
import { getDiscussion, getPostForViewer, listPosts } from "../posts";

export const posts = router();

const mediaOrHttps = z
  .string()
  .trim()
  .max(300)
  .refine((v) => /^\/media\/[\w-]+\.(png|jpg|webp|gif)$/.test(v) || /^https:\/\/\S+$/.test(v), "Use an uploaded image or an https:// link.");
/** New covers must be uploaded: an outside image would let its host log every reader. An old outside cover may stay. */
const checkCover = (next: string | null | undefined, current: string | null = null) => {
  if (next && !next.startsWith("/media/") && next !== current) throw new HttpError(422, "Upload the cover image.", { coverUrl: "Upload the cover image instead of linking to another site." });
};

const postSchema = z.object({
  title: z.string().trim().min(5, "Give your article a clear title (5+ characters).").max(140),
  content: z.string().min(1, "Write something first.").max(60_000),
  excerpt: z.string().trim().max(300).optional(),
  coverUrl: mediaOrHttps.nullable().optional().or(z.literal("").transform(() => null)),
  categoryId: z.string().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(6).default([]),
  references: z.array(z.object({ title: z.string().trim().min(1).max(160), url: z.string().trim().url().refine((u) => /^https?:\/\//.test(u), "Use http(s) links.") })).max(20).default([]),
  status: z.enum(["draft", "published"]).default("draft"),
});

async function syncTags(postId: string, names: string[]) {
  const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  const ids: string[] = [];
  for (const name of unique) {
    const slug = slugify(name, 30);
    const tag = await db.tag.upsert({ where: { slug }, update: {}, create: { slug, name: name.toLowerCase() } });
    ids.push(tag.id);
  }
  await db.postTag.deleteMany({ where: { postId } });
  if (ids.length) await db.postTag.createMany({ data: ids.map((tagId) => ({ postId, tagId })) });
}

posts.get("/", async (c) => {
  const q = c.req.query();
  return c.json(await listPosts({ q: q.q, category: q.category, tag: q.tag, author: q.author, page: Number(q.page) || 1 }));
});

posts.get("/mine", async (c) => {
  const v = need(c, "blog.create");
  const rows = await db.post.findMany({ where: { authorId: v.id }, orderBy: { updatedAt: "desc" }, include: { _count: { select: { comments: true } }, category: true } });
  return c.json({ items: rows.map((p) => ({ id: p.id, slug: p.slug, title: p.title, status: p.status, updatedAt: p.updatedAt, publishedAt: p.publishedAt, views: p.viewCount, comments: p._count.comments, category: p.category?.name ?? null })) });
});

posts.get("/:slug", async (c) => {
  const post = await getPostForViewer(c.req.param("slug"), viewerOf(c));
  if (!post) throw new HttpError(404, "Article not found.");
  return c.json({ post });
});

/** Editing payload for the author (raw fields incl. tag names and references). */
posts.get("/:id/edit", async (c) => {
  const v = need(c, "blog.create");
  const p = await db.post.findUnique({ where: { id: c.req.param("id") }, include: { tags: { include: { tag: true } } } });
  if (!p || p.authorId !== v.id) throw new HttpError(404, "Article not found.");
  return c.json({ post: { ...p, tags: p.tags.map((t) => t.tag.name), references: JSON.parse(p.references) } });
});

posts.post("/", async (c) => {
  const v = need(c, "blog.create");
  await rateLimit(`post:create:${v.id}`, 15, 3600_000);
  const d = await body(c, postSchema);
  checkCover(d.coverUrl);
  if (d.categoryId && !(await db.category.findUnique({ where: { id: d.categoryId } }))) throw new HttpError(422, "Unknown category.", { categoryId: "Pick a listed category." });
  const slug = await uniqueSlug(d.title, async (s) => !!(await db.post.findUnique({ where: { slug: s } })));
  const publish = d.status === "published";
  const post = await db.post.create({
    data: {
      slug,
      title: d.title,
      content: d.content,
      excerpt: d.excerpt || excerptOf(d.content),
      coverUrl: d.coverUrl ?? null,
      categoryId: d.categoryId ?? null,
      references: JSON.stringify(d.references),
      authorId: v.id,
      status: d.status,
      publishedAt: publish ? new Date() : null,
    },
  });
  await syncTags(post.id, d.tags);
  await db.postRevision.create({ data: { postId: post.id, title: d.title, content: d.content, editorId: v.id } });
  return ok(c, { id: post.id, slug: post.slug });
});

posts.patch("/:id", async (c) => {
  const v = need(c, "blog.create");
  const p = await db.post.findUnique({ where: { id: c.req.param("id") } });
  if (!p || p.authorId !== v.id) throw new HttpError(404, "Article not found.");
  if (p.status === "removed") throw new HttpError(403, "This article was removed by a moderator and cannot be edited.");
  const d = await body(c, postSchema);
  checkCover(d.coverUrl, p.coverUrl);
  if (d.categoryId && !(await db.category.findUnique({ where: { id: d.categoryId } }))) throw new HttpError(422, "Unknown category.", { categoryId: "Pick a listed category." });
  const publishNow = d.status === "published" && p.status !== "published";
  await db.post.update({
    where: { id: p.id },
    data: {
      title: d.title,
      content: d.content,
      excerpt: d.excerpt || excerptOf(d.content),
      coverUrl: d.coverUrl ?? null,
      categoryId: d.categoryId ?? null,
      references: JSON.stringify(d.references),
      status: d.status,
      publishedAt: publishNow ? new Date() : d.status === "draft" ? null : p.publishedAt,
    },
  });
  await syncTags(p.id, d.tags);
  if (p.title !== d.title || p.content !== d.content) await db.postRevision.create({ data: { postId: p.id, title: d.title, content: d.content, editorId: v.id } });
  return ok(c, { slug: p.slug });
});

posts.delete("/:id", async (c) => {
  const v = needUser(c);
  const p = await db.post.findUnique({ where: { id: c.req.param("id") } });
  if (!p || p.authorId !== v.id) throw new HttpError(404, "Article not found.");
  await db.post.delete({ where: { id: p.id } });
  return ok(c);
});

posts.post("/:id/view", async (c) => {
  const id = c.req.param("id");
  try {
    await rateLimit(`post:view:${id}:${clientIp(c)}`, 5, 60_000);
    await db.post.updateMany({ where: { id, status: "published" }, data: { viewCount: { increment: 1 } } });
  } catch (err) {
    if (err instanceof HttpError && err.status === 429) return ok(c);
    throw err;
  }
  return ok(c);
});

// ── Discussions ──
posts.get("/:id/comments", async (c) => {
  const id = c.req.param("id");
  const p = await db.post.findUnique({ where: { id }, select: { status: true } });
  if (!p || p.status !== "published") throw new HttpError(404, "Article not found.");
  return c.json(await getDiscussion(id, viewerOf(c)));
});

posts.post("/:id/comments", async (c) => {
  const v = need(c, "discussion.participate");
  await rateLimit(`comment:${v.id}`, 10, 60_000, "You're posting quickly. Please wait a moment.");
  const d = await body(c, z.object({ body: z.string().trim().min(3, "Write at least a few words.").max(4000), parentId: z.string().nullable().optional() }));
  const post = await db.post.findUnique({ where: { id: c.req.param("id") }, include: { author: { include: { profile: true } } } });
  if (!post || post.status !== "published") throw new HttpError(404, "Article not found.");
  rejectDuplicate(v.id, `comment:${post.id}`, d.body);

  let kind = "question";
  let parent: { id: string; kind: string; authorId: string; status: string; depth: number } | null = null;
  if (d.parentId) {
    const pr = await db.comment.findUnique({ where: { id: d.parentId } });
    if (!pr || pr.postId !== post.id || pr.status !== "visible") throw new HttpError(404, "The comment you are replying to is no longer available.");
    let depth = 1;
    for (let cur = pr; cur.parentId && depth < 8; depth++) {
      const next = await db.comment.findUnique({ where: { id: cur.parentId } });
      if (!next) break;
      cur = next;
    }
    if (depth >= 6) throw new HttpError(422, "This thread is nested deeply enough — start a new follow-up from the top answer.");
    kind = pr.kind === "question" ? "answer" : "followup";
    parent = { id: pr.id, kind: pr.kind, authorId: pr.authorId, status: pr.status, depth };
  }
  const comment = await db.comment.create({ data: { postId: post.id, authorId: v.id, parentId: parent?.id ?? null, kind, body: d.body } });

  const url = `${appUrl()}/articles/${post.slug}#c-${comment.id}`;
  const excerpt = excerptOf(d.body, 220);
  if (!parent) {
    if (post.authorId !== v.id)
      void notifyUser(post.authorId, "discussions", "newQuestion", (u) => ({ name: u.name, asker: v.name, post: post.title, excerpt, url }), `q:${comment.id}`);
  } else if (parent.authorId !== v.id) {
    void notifyUser(parent.authorId, "discussions", "newReply", (u) => ({ name: u.name, replier: v.name, post: post.title, excerpt, url, what: parent!.kind === "question" ? "question" : parent!.kind === "answer" ? "answer" : "reply" }), `r:${comment.id}`);
  }
  return ok(c, { id: comment.id });
});

export const comments = router();

comments.post("/:id/vote", async (c) => {
  const v = need(c, "discussion.participate");
  await rateLimit(`vote:${v.id}`, 60, 60_000);
  const id = c.req.param("id");
  const cm = await db.comment.findUnique({ where: { id } });
  if (!cm || cm.status !== "visible") throw new HttpError(404, "Comment not found.");
  if (cm.authorId === v.id) throw new HttpError(403, "You cannot vote on your own contribution.");
  const key = { commentId_userId: { commentId: id, userId: v.id } };
  const existing = await db.commentVote.findUnique({ where: key });
  if (existing) await db.commentVote.delete({ where: key });
  else await db.commentVote.create({ data: { commentId: id, userId: v.id } });
  const votes = await db.commentVote.count({ where: { commentId: id } });
  return ok(c, { voted: !existing, votes });
});

comments.delete("/:id", async (c) => {
  const v = needUser(c);
  const cm = await db.comment.findUnique({ where: { id: c.req.param("id") } });
  if (!cm || cm.authorId !== v.id) throw new HttpError(404, "Comment not found.");
  await db.comment.update({ where: { id: cm.id }, data: { status: "removed" } });
  return ok(c);
});

export const reports = router();

reports.post("/", async (c) => {
  const v = need(c, "report.create");
  await rateLimit(`report:${v.id}`, 10, 3600_000);
  const d = await body(c, z.object({ targetType: z.enum(["post", "comment"]), targetId: z.string().min(1), reason: z.enum(["spam", "abuse", "misinformation", "off-topic", "other"]), details: z.string().trim().max(1000).optional() }));
  const exists = d.targetType === "post" ? await db.post.findUnique({ where: { id: d.targetId } }) : await db.comment.findUnique({ where: { id: d.targetId } });
  if (!exists) throw new HttpError(404, "That content no longer exists.");
  await db.report.upsert({
    where: { reporterId_targetType_targetId: { reporterId: v.id, targetType: d.targetType, targetId: d.targetId } },
    update: {},
    create: { reporterId: v.id, targetType: d.targetType, targetId: d.targetId, reason: d.reason, details: d.details },
  });
  return ok(c); // idempotent: reporting twice is not an error
});

