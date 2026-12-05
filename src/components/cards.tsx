import Link from "next/link";
import { CaretDown } from "@phosphor-icons/react/ssr";
import type { PostCard as PostCardData } from "@/server/posts";
import type { ResourceItem } from "@/server/resources";
import { Avatar, Cover, DifficultyChip, fmtDate } from "./ui/misc";

export function PostCard({ post, order }: { post: PostCardData; order?: number }) {
  return (
    <article className={`card hover post-card ${post.coverUrl ? "post-card--image" : "post-card--text"}`} style={order === undefined ? undefined : { order }}>
      {post.coverUrl && <Link href={`/articles/${post.slug}`} className="post-card-cover-link" aria-label={post.title}>
        <Cover src={post.coverUrl} alt={`${post.title} cover image`} />
      </Link>}
      <div className="meta">
        {post.category && <span className="label-mono">{post.category.name}</span>}
        <span>{fmtDate(post.publishedAt)}</span>
      </div>
      <h3><Link href={`/articles/${post.slug}`}>{post.title}</Link></h3>
      {post.excerpt && <p className="muted small">{post.excerpt}</p>}
      <div className="meta post-card-by">
        <Avatar name={post.author.name} src={post.author.avatarUrl} />
        <Link href={`/members/${post.author.slug}`}>{post.author.name}</Link>
        {post.comments > 0 && <span>· {post.comments} {post.comments === 1 ? "response" : "responses"}</span>}
      </div>
    </article>
  );
}

/** Two independent card stacks avoid shared grid-row heights and preserve normal order on narrow screens. */
export function PostCardGrid({ posts }: { posts: PostCardData[] }) {
  if (!posts.length) return null;
  const groups = Array.from({ length: Math.min(2, posts.length) }, () => [] as { post: PostCardData; index: number }[]);
  posts.forEach((post, index) => groups[index % groups.length].push({ post, index }));

  return (
    <div className={`article-card-grid${groups.length === 1 ? " one-column" : ""}`}>
      {groups.map((group, column) => (
        <div key={column} className="article-card-column">
          {group.map(({ post, index }) => <PostCard key={post.id} post={post} order={index} />)}
        </div>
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
