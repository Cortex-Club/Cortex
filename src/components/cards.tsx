import Link from "next/link";
import type { Viewer } from "@/lib/auth";
import { STAGE_LABEL } from "@/lib/constants";
import type { PostCard as PostCardData } from "@/server/posts";
import type { ResourceItem } from "@/server/routes/resources";
import type { ProblemCard as ProblemCardData } from "@/server/routes/problems";
import { Toggle } from "./ui/act";
import { Avatar, Cover, DifficultyChip, fmtDate } from "./ui/misc";

export function PostCard({ post }: { post: PostCardData }) {
  return (
    <article className="card hover post-card">
      <Link href={`/insights/${post.slug}`} aria-label={post.title}>
        <Cover src={post.coverUrl} alt={`${post.title} cover image`} />
      </Link>
      <div className="meta" style={{ marginBottom: 10 }}>
        {post.category && <span className="chip on">{post.category.name}</span>}
        <span>{fmtDate(post.publishedAt)}</span>
      </div>
      <h3><Link href={`/insights/${post.slug}`}>{post.title}</Link></h3>
      {post.excerpt && <p className="muted small">{post.excerpt}</p>}
      <div className="meta" style={{ marginTop: 14 }}>
        <Avatar name={post.author.name} src={post.author.avatarUrl} />
        <Link href={`/members/${post.author.slug}`}>{post.author.name}</Link>
        <span>· {post.comments} {post.comments === 1 ? "response" : "responses"}</span>
      </div>
    </article>
  );
}

export function ResourceCard({ r, viewer }: { r: ResourceItem; viewer: Viewer | null }) {
  return (
    <article className="card hover stack resource-card" style={{ display: "flex", flexDirection: "column" }}>
      <div className="meta">
        <span className="chip on">{r.topic}</span>
        <DifficultyChip level={r.difficulty} />
        {r.readMinutes && <span>{r.readMinutes} min read</span>}
      </div>
      <h3 className="resource-title" style={{ margin: 0 }}>
        <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}<span className="resource-external" aria-hidden="true">↗</span></a>
      </h3>
      <div className="small muted">{r.publisher}{r.publishedOn ? ` · ${fmtDate(r.publishedOn)}` : ""}</div>
      <p className="small" style={{ margin: 0 }}>{r.summary}</p>
      {r.whyRead && <p className="small muted" style={{ margin: 0 }}><b style={{ color: "var(--fg)" }}>Why read it: </b>{r.whyRead}</p>}
      {r.prerequisites && <p className="small muted" style={{ margin: 0 }}><b style={{ color: "var(--fg)" }}>Prerequisites: </b>{r.prerequisites}</p>}
      <div className="row between" style={{ marginTop: "auto", paddingTop: 8 }}>
        <div className="chips">{r.tags.slice(0, 3).map((t) => <Link key={t} className="chip" href={`/research?tag=${encodeURIComponent(t)}`}>#{t}</Link>)}</div>
        <Toggle url={`/api/resources/${r.id}/bookmark`} initial={r.saved} onLabel="Saved" offLabel="Save" field="saved" signInHref={viewer ? undefined : "/login?next=/research"} />
      </div>
    </article>
  );
}

export function ProblemCard({ p }: { p: ProblemCardData }) {
  return (
    <article className="card hover" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="meta">
        <DifficultyChip level={p.difficulty} />
        <span className={`chip ${p.stage === "open" ? "" : "on"}`}>{STAGE_LABEL[p.stage]}</span>
      </div>
      <h3 style={{ margin: 0 }}><Link href={`/problems/${p.slug}`}>{p.title}</Link></h3>
      <p className="small muted" style={{ margin: 0 }}>{p.summary}</p>
      <div className="chips">{p.concepts.slice(0, 3).map((c) => <span key={c} className="chip">{c}</span>)}</div>
      <div className="meta" style={{ marginTop: "auto" }}>
        <span>{p.interested} interested</span>
        <span>· {p.teams} {p.teams === 1 ? "team" : "teams"}</span>
        {p.deadline && <span>· due {fmtDate(p.deadline)}</span>}
      </div>
    </article>
  );
}

export function RoadmapCard({ r }: { r: { slug: string; title: string; description: string; topic: string; difficulty: string; estimatedHours: number | null; stages: number; topics: number; done: number; saved: boolean } }) {
  const pct = r.topics ? Math.round((r.done / r.topics) * 100) : 0;
  return (
    <article className="card hover" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="meta"><span className="chip on">{r.topic}</span><DifficultyChip level={r.difficulty} />{r.estimatedHours && <span>~{r.estimatedHours} h</span>}</div>
      <h3 style={{ margin: 0 }}><Link href={`/learn/${r.slug}`}>{r.title}</Link></h3>
      <p className="small muted" style={{ margin: 0 }}>{r.description}</p>
      <div className="meta" style={{ marginTop: "auto" }}>{r.stages} stages · {r.topics} topics</div>
      {(r.saved || r.done > 0) && (
        <div>
          <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Your progress"><i style={{ width: `${pct}%` }} /></div>
          <span className="small muted">{pct}% complete</span>
        </div>
      )}
    </article>
  );
}
