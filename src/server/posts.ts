import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { Viewer } from "@/lib/auth";
import { parseJson, parseList } from "@/lib/utils";

export const POSTS_PER_PAGE = 9;

const card = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  coverUrl: true,
  featured: true,
  publishedAt: true,
  viewCount: true,
  category: { select: { slug: true, name: true } },
  tags: { select: { tag: { select: { slug: true, name: true } } } },
  author: { select: { id: true, profile: { select: { slug: true, displayName: true, avatarUrl: true } } } },
  _count: { select: { comments: true } },
} satisfies Prisma.PostSelect;

type CardRow = Prisma.PostGetPayload<{ select: typeof card }>;

export function toCard(p: CardRow) {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    excerpt: p.excerpt,
    coverUrl: p.coverUrl,
    featured: p.featured,
    publishedAt: p.publishedAt,
    comments: p._count.comments,
    category: p.category,
    tags: p.tags.map((t) => t.tag),
    author: { name: p.author.profile?.displayName ?? "Member", slug: p.author.profile?.slug ?? "", avatarUrl: p.author.profile?.avatarUrl ?? null },
  };
}
export type PostCard = ReturnType<typeof toCard>;

export type PostFilters = { q?: string; category?: string; tag?: string; author?: string; featured?: boolean; page?: number; take?: number };

export async function listPosts(f: PostFilters) {
  const where: Prisma.PostWhereInput = { status: "published" };
  if (f.q) where.OR = [{ title: { contains: f.q, mode: "insensitive" } }, { excerpt: { contains: f.q, mode: "insensitive" } }, { content: { contains: f.q, mode: "insensitive" } }];
  if (f.category) where.category = { slug: f.category };
  if (f.tag) where.tags = { some: { tag: { slug: f.tag } } };
  if (f.author) where.author = { profile: { slug: f.author } };
  if (f.featured) where.featured = true;
  const take = f.take ?? POSTS_PER_PAGE;
  const page = Math.max(1, f.page ?? 1);
  const [rows, total] = await Promise.all([
    db.post.findMany({ where, select: card, orderBy: [{ publishedAt: "desc" }], skip: (page - 1) * take, take }),
    db.post.count({ where }),
  ]);
  return { items: rows.map(toCard), total, page, pages: Math.max(1, Math.ceil(total / take)) };
}

/** Post for reading. Drafts/removed posts are visible only to their author and moderators. */
export async function getPostForViewer(slug: string, viewer: Viewer | null) {
  const p = await db.post.findUnique({
    where: { slug },
    include: { category: true, tags: { include: { tag: true } }, author: { include: { profile: true } } },
  });
  if (!p) return null;
  const isOwner = viewer?.id === p.authorId;
  const isMod = !!viewer?.perms.has("blog.moderate");
  if (p.status !== "published" && !isOwner && !isMod) return null;
  // Same visibility rule as the member page: a private, inactive or unverified profile gets no link and no bio.
  const shown = !!p.author.profile?.isPublic && p.author.accountStatus === "active" && !!p.author.emailVerifiedAt;
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    excerpt: p.excerpt,
    coverUrl: p.coverUrl,
    content: p.content,
    status: p.status,
    removedReason: isOwner || isMod ? p.removedReason : null,
    featured: p.featured,
    publishedAt: p.publishedAt,
    updatedAt: p.updatedAt,
    viewCount: p.viewCount,
    references: parseJson<{ title: string; url: string }[]>(p.references, []),
    category: p.category && { id: p.category.id, slug: p.category.slug, name: p.category.name },
    tags: p.tags.map((t) => ({ slug: t.tag.slug, name: t.tag.name })),
    author: { id: p.authorId, name: p.author.profile?.displayName ?? "Member", slug: shown ? p.author.profile?.slug ?? "" : "", avatarUrl: p.author.profile?.avatarUrl ?? null, bio: shown ? p.author.profile?.bio ?? null : null },
    isOwner,
  };
}

export async function relatedPosts(post: { id: string; category: { id: string } | null; tags: { slug: string }[] }, take = 3) {
  const or: Prisma.PostWhereInput[] = [];
  if (post.category) or.push({ categoryId: post.category.id });
  if (post.tags.length) or.push({ tags: { some: { tag: { slug: { in: post.tags.map((t) => t.slug) } } } } });
  if (!or.length) return [];
  const rows = await db.post.findMany({ where: { status: "published", id: { not: post.id }, OR: or }, select: card, orderBy: { publishedAt: "desc" }, take });
  return rows.map(toCard);
}

export type CommentNode = {
  id: string;
  kind: string;
  body: string;
  status: string;
  createdAt: Date;
  votes: number;
  voted: boolean;
  mine: boolean;
  author: { name: string; slug: string; avatarUrl: string | null; isMember: boolean };
  replies: CommentNode[];
};

/** Discussion tree for a post. Public to read; `voted`/`mine` are personalised for a signed-in viewer. */
export async function getDiscussion(postId: string, viewer: Viewer | null): Promise<{ nodes: CommentNode[]; total: number }> {
  const rows = await db.comment.findMany({
    where: { postId, status: { not: "removed" } },
    include: {
      author: { select: { membershipStatus: true, profile: { select: { slug: true, displayName: true, avatarUrl: true } } } },
      votes: { select: { userId: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const byId = new Map<string, CommentNode>();
  for (const r of rows) {
    const hidden = r.status === "hidden";
    byId.set(r.id, {
      id: r.id,
      kind: r.kind,
      body: hidden ? "" : r.body,
      status: r.status,
      createdAt: r.createdAt,
      votes: r.votes.length,
      voted: !!viewer && r.votes.some((v) => v.userId === viewer.id),
      mine: viewer?.id === r.authorId,
      author: { name: r.author.profile?.displayName ?? "Member", slug: r.author.profile?.slug ?? "", avatarUrl: r.author.profile?.avatarUrl ?? null, isMember: r.author.membershipStatus === "approved" },
      replies: [],
    });
  }
  const roots: CommentNode[] = [];
  for (const r of rows) {
    const node = byId.get(r.id)!;
    const parent = r.parentId ? byId.get(r.parentId) : undefined;
    if (parent) parent.replies.push(node);
    else if (!r.parentId) roots.push(node);
  }
  // Questions: most-upvoted first; answers inside: most-upvoted first
  const sortVotes = (a: CommentNode[]) => {
    a.sort((x, y) => y.votes - x.votes || x.createdAt.getTime() - y.createdAt.getTime());
    a.forEach((n) => n.kind === "question" && sortVotes(n.replies));
  };
  sortVotes(roots);
  return { nodes: roots, total: rows.length };
}

export async function categoriesWithCounts() {
  const cats = await db.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { posts: { where: { status: "published" } } } } } });
  return cats.map((c) => ({ id: c.id, slug: c.slug, name: c.name, count: c._count.posts }));
}

export async function popularTags(take = 14) {
  const tags = await db.tag.findMany({ include: { _count: { select: { posts: { where: { post: { status: "published" } } } } } } });
  return tags
    .filter((t) => t._count.posts > 0)
    .sort((a, b) => b._count.posts - a._count.posts)
    .slice(0, take)
    .map((t) => ({ slug: t.slug, name: t.name, count: t._count.posts }));
}

export { parseList };
