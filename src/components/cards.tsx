import Link from "next/link";
import { CaretDown } from "@phosphor-icons/react/ssr";
import type { PostCard as PostCardData } from "@/server/posts";
import type { ResourceItem } from "@/server/resources";
import { Avatar, Cover, DifficultyChip, fmtDate } from "./ui/misc";

type PostCardVariant = "featured-main" | "featured-side" | "latest" | "related";

export function PostCard({ post, variant = "latest" }: { post: PostCardData; variant?: PostCardVariant }) {
  const hasCover = !!post.coverUrl && variant !== "featured-side";
  return (
    <article className={`card hover post-card ${hasCover ? "post-card--image" : "post-card--text"} post-card--${variant}`}>
      {hasCover && <Link href={`/articles/${post.slug}`} className="post-card-cover-link" aria-label={post.title}>
        <Cover src={post.coverUrl} alt={`${post.title} cover image`} />
      </Link>}
      <time className="article-date" dateTime={post.publishedAt?.toISOString()}>{fmtDate(post.publishedAt)}</time>
      <h3><Link href={`/articles/${post.slug}`}>{post.title}</Link></h3>
      {post.excerpt && <p className="muted small">{post.excerpt}</p>}
      <div className="meta post-card-by">
        <Avatar name={post.author.name} src={post.author.avatarUrl} />
        <Link href={`/members/${post.author.slug}`}>{post.author.name}</Link>
      </div>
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
        <article key={post.id} className={`article-list-row${post.coverUrl ? "" : " article-list-row--text"}`}>
          <time className="article-date" dateTime={post.publishedAt?.toISOString()}>{fmtDate(post.publishedAt)}</time>
          <div className="article-list-body">
            <h3><Link href={`/articles/${post.slug}`}>{post.title}</Link></h3>
            {post.excerpt && <p className="muted small">{post.excerpt}</p>}
            <div className="meta post-card-by"><Avatar name={post.author.name} src={post.author.avatarUrl} /><Link href={`/members/${post.author.slug}`}>{post.author.name}</Link></div>
          </div>
          {post.coverUrl && <Link href={`/articles/${post.slug}`} className="article-list-thumb" aria-label={`${post.title} cover image`}><Cover src={post.coverUrl} alt="" /></Link>}
        </article>
      ))}
    </div>
  );
}

export function ResourceCard({ r }: { r: ResourceItem }) {
  return (
    <article className="resource-card">
      <h3 className="resource-title">
        <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}<span className="resource-external" aria-hidden="true">↗</span></a>
      </h3>
      <details className="res-details">
        <summary aria-label={`Show details for ${r.title}`} title="Show resource details"><CaretDown size={16} aria-hidden="true" /></summary>
        <div className="res-details-body">
          <p className="res-meta">{[r.topic, r.difficulty.charAt(0).toUpperCase() + r.difficulty.slice(1), r.readMinutes ? `${r.readMinutes} min` : null].filter(Boolean).join(" · ")}</p>
          <p className="res-by">{r.publisher}{r.publishedOn ? ` · ${fmtDate(r.publishedOn)}` : ""}</p>
          <p className="res-sum">{r.summary}</p>
          {r.whyRead && <p className="res-why">{r.whyRead}</p>}
        </div>
      </details>
    </article>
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
