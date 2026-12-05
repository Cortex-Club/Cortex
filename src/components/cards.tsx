import Link from "next/link";
import type { PostCard as PostCardData } from "@/server/posts";
import type { ResourceItem } from "@/server/resources";
import { Avatar, Cover, DifficultyChip, fmtDate } from "./ui/misc";

type PostCardVariant = "featured-main" | "featured-side" | "latest" | "related";

export function PostCard({ post, variant = "latest" }: { post: PostCardData; variant?: PostCardVariant }) {
  const hasCover = !!post.coverUrl && variant !== "featured-side";
  return (
    <article className={`card hover post-card ${hasCover ? "post-card--image" : "post-card--text"} post-card--${variant}`}>
      <Link href={`/articles/${post.slug}`} className="post-card-link">
        {hasCover && <Cover src={post.coverUrl} alt="" />}
        <time className="article-date" dateTime={post.publishedAt?.toISOString()}>{fmtDate(post.publishedAt)}</time>
        <h3>{post.title}</h3>
        {post.excerpt && <p className="muted small">{post.excerpt}</p>}
        <div className="meta post-card-by">
          <Avatar name={post.author.name} src={post.author.avatarUrl} />
          <span>{post.author.name}</span>
        </div>
      </Link>
    </article>
  );
}

export function FeaturedPostGrid({ posts }: { posts: PostCardData[] }) {
  if (!posts.length) return null;
  return (
    <div className={`article-feature-grid${posts.length === 1 ? " is-single" : ""}`}>
      <PostCard post={posts[0]} variant="featured-main" />
      {posts.length > 1 && <div className="article-feature-stack">
        {posts.slice(1).map((post) => <PostCard key={post.id} post={post} variant="featured-side" />)}
      </div>}
    </div>
  );
}

export function PostCardGrid({ posts, variant = "related" }: { posts: PostCardData[]; variant?: "latest" | "related" }) {
  if (!posts.length) return null;
  return (
    <div className={`article-card-grid article-card-grid--${variant}`}>
      {posts.map((post) => <PostCard key={post.id} post={post} variant={variant} />)}
    </div>
  );
}

export function PostCardList({ posts }: { posts: PostCardData[] }) {
  if (!posts.length) return null;
  return (
    <div className="article-list">
      {posts.map((post) => (
        <Link key={post.id} href={`/articles/${post.slug}`} className={`article-list-row${post.coverUrl ? "" : " article-list-row--text"}`}>
          <time className="article-date" dateTime={post.publishedAt?.toISOString()}>{fmtDate(post.publishedAt)}</time>
          <div className="article-list-body">
            <h3>{post.title}</h3>
            {post.excerpt && <p className="muted small">{post.excerpt}</p>}
            <div className="meta post-card-by"><Avatar name={post.author.name} src={post.author.avatarUrl} /><span>{post.author.name}</span></div>
          </div>
          {post.coverUrl && <span className="article-list-thumb"><Cover src={post.coverUrl} alt="" /></span>}
        </Link>
      ))}
    </div>
  );
}

export function ResourceCard({ r }: { r: ResourceItem }) {
  const level = ["beginner", "intermediate", "advanced"].indexOf(r.difficulty.toLowerCase());
  const difficulty = r.difficulty.charAt(0).toUpperCase() + r.difficulty.slice(1);
  const source = [r.publisher?.trim(), r.publishedOn ? fmtDate(r.publishedOn) : null, r.readMinutes ? `${r.readMinutes} min read` : null].filter(Boolean).join(" · ");
  const whyRead = r.whyRead?.trim();
  return (
    <a href={r.url} target="_blank" rel="noopener noreferrer" className="resource-card">
      <span className="res-meta">
        <span className="res-topic">{r.topic}</span>
        <span className="res-difficulty">
          <span className="res-level-bars" aria-hidden="true">{[0, 1, 2].map((bar) => <span key={bar} className={level >= bar ? "is-filled" : ""} />)}</span>
          <span>{difficulty}</span>
        </span>
      </span>
      <div className="resource-title-row">
        <h3 className="resource-title">{r.title}</h3>
        <span className="resource-external" aria-hidden="true">↗</span>
      </div>
      {source && <span className="res-by">{source}</span>}
      {r.summary?.trim() && <span className="res-description">{r.summary}</span>}
      {whyRead && <span className="res-why"><span className="res-why-label">WHY READ</span><span className="res-why-copy">{whyRead}</span></span>}
    </a>
  );
}

type RoadmapLite = { slug: string; title: string; description: string; topic: string; difficulty: string; estimatedHours: number | null; stages: number; topics: number };

/** A read-only roadmap card with its topic, level, and stage counts. */
export function RoadmapCard({ r }: { r: RoadmapLite }) {
  return (
    <article className="rm-card">
      <div className="rm-top">
        <span className="rm-topic">{r.topic}</span>
        <DifficultyChip level={r.difficulty} />
      </div>
      <h3 className="rm-title"><Link href={`/learn/${r.slug}`} className="rm-link">{r.title}</Link></h3>
      <p className="rm-desc">{r.description}</p>
      <div className="rm-foot">
        <span>{r.stages} {r.stages === 1 ? "stage" : "stages"} · {r.topics} {r.topics === 1 ? "topic" : "topics"}{r.estimatedHours ? ` · ~${r.estimatedHours} h` : ""}</span>
        <span className="rm-go" aria-hidden="true">→</span>
      </div>
    </article>
  );
}
