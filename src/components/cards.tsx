import Link from "next/link";
import type { PostCard as PostCardData } from "@/server/posts";
import type { ResourceItem } from "@/server/resources";
import { Avatar, Cover, DifficultyChip, fmtDate } from "./ui/misc";

export function PostCard({ post }: { post: PostCardData }) {
  return (
    <article className="card hover post-card">
      {post.coverUrl && <Link href={`/insights/${post.slug}`} aria-label={post.title}>
        <Cover src={post.coverUrl} alt={`${post.title} cover image`} />
      </Link>}
      <div className="meta">
        {post.category && <span className="label-mono">{post.category.name}</span>}
        <span>{fmtDate(post.publishedAt)}</span>
      </div>
      <h3><Link href={`/insights/${post.slug}`}>{post.title}</Link></h3>
      {post.excerpt && <p className="muted small">{post.excerpt}</p>}
      <div className="meta post-card-by">
        <Avatar name={post.author.name} src={post.author.avatarUrl} />
        <Link href={`/members/${post.author.slug}`}>{post.author.name}</Link>
        {post.comments > 0 && <span>· {post.comments} {post.comments === 1 ? "response" : "responses"}</span>}
      </div>
    </article>
  );
}

export function ResourceCard({ r }: { r: ResourceItem }) {
  return (
    <article className="resource-card">
      <p className="res-meta">{[r.topic, r.difficulty.charAt(0).toUpperCase() + r.difficulty.slice(1), r.readMinutes ? `${r.readMinutes} min` : null].filter(Boolean).join(" · ")}</p>
      <h3 className="resource-title">
        <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}<span className="resource-external" aria-hidden="true">↗</span></a>
      </h3>
      <p className="res-by">{r.publisher}{r.publishedOn ? ` · ${fmtDate(r.publishedOn)}` : ""}</p>
      <p className="res-sum">{r.summary}</p>
      {r.whyRead && <p className="res-why">{r.whyRead}</p>}
    </article>
  );
}

type RoadmapLite = { slug: string; title: string; description: string; topic: string; difficulty: string; estimatedHours: number | null; stages: number; topics: number; done: number; saved: boolean };

/**
 * A roadmap as a route: topic, the level meter, then a line of stops (one per stage) that fills
 * with your progress. The whole card is the link.
 */
export function RoadmapCard({ r }: { r: RoadmapLite }) {
  const pct = r.topics ? Math.round((r.done / r.topics) * 100) : 0;
  const started = r.saved || r.done > 0;
  const stops = Math.max(1, Math.min(r.stages, 8));
  return (
    <article className="rm-card">
      <div className="rm-top">
        <span className="rm-topic">{r.topic}</span>
        <DifficultyChip level={r.difficulty} />
      </div>
      <h3 className="rm-title"><Link href={`/learn/${r.slug}`} className="rm-link">{r.title}</Link></h3>
      <p className="rm-desc">{r.description}</p>
      <div className="rm-route" aria-hidden="true" style={{ ["--fill" as string]: `${pct}%` }}>
        {Array.from({ length: stops }, (_, k) => <i key={k} data-on={pct >= ((k + 1) / stops) * 100 ? "" : undefined} />)}
      </div>
      <div className="rm-foot">
        <span>{r.stages} {r.stages === 1 ? "stage" : "stages"} · {r.topics} {r.topics === 1 ? "topic" : "topics"}{r.estimatedHours ? ` · ~${r.estimatedHours} h` : ""}</span>
        {started ? <span className="rm-pct" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Your progress">{pct}%</span> : <span className="rm-go" aria-hidden="true">→</span>}
      </div>
    </article>
  );
}
