import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { getDiscussion, getPostForViewer, relatedPosts } from "@/server/posts";
import { Markdown } from "@/components/ui/markdown";
import { Avatar, Cover, fmtDate } from "@/components/ui/misc";
import { PostCard } from "@/components/cards";
import { Act } from "@/components/ui/act";
import { Discussion } from "./discussion";
import { ReportButton } from "./report-button";
import { ViewPing } from "./view-ping";
import { readingMinutes } from "@/lib/utils";
import { JsonLd, ORG, abs } from "@/components/seo/json-ld";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await db.post.findFirst({ where: { slug, status: "published" }, select: { title: true, excerpt: true } });
  return p ? { title: p.title, description: p.excerpt ?? undefined, openGraph: { title: p.title, description: p.excerpt ?? undefined, type: "article" } } : { title: "Article" };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getViewer();
  const post = await getPostForViewer(slug, viewer);
  if (!post) notFound();
  const published = post.status === "published";
  const [related, discussion] = await Promise.all([published ? relatedPosts(post) : [], published ? getDiscussion(post.id, viewer) : { nodes: [], total: 0 }]);
  const canModerate = !!viewer?.perms.has("blog.moderate");

  return (
    <article className="container" style={{ paddingTop: 48, paddingBottom: 80 }}>
      {published && <ViewPing id={post.id} />}
      {published && <JsonLd data={{
        "@type": "Article", headline: post.title, description: post.excerpt ?? undefined, url: abs(`/insights/${post.slug}`),
        datePublished: (post.publishedAt ?? post.updatedAt).toISOString(), dateModified: post.updatedAt.toISOString(),
        image: post.coverUrl ? abs(post.coverUrl) : abs("/opengraph-image"), articleSection: post.category?.name,
        author: { "@type": "Person", name: post.author.name, ...(post.author.bio && { description: post.author.bio }), ...(post.author.avatarUrl && { image: abs(post.author.avatarUrl) }), ...(post.author.slug && { url: abs(`/members/${post.author.slug}`) }) },
        publisher: { "@id": ORG["@id"] },
      }} />}
      {!published && (
        <div className="alert warn" role="status">
          {post.status === "draft" ? "This is a draft — only you can see it." : `This article was removed by a moderator${post.removedReason ? `: ${post.removedReason}` : "."}`}
        </div>
      )}
      <div style={{ maxWidth: 780, margin: "0 auto" }}>
        <Breadcrumbs trail={[["Insights", "/insights"], ...(post.category ? [[post.category.name, `/insights?category=${post.category.slug}`] as [string, string]] : [])]} />
        <div className="meta row" style={{ gap: 10, color: "var(--muted)", fontSize: "0.82rem" }}>
          {post.category && <Link href={`/insights?category=${post.category.slug}`} className="chip on">{post.category.name}</Link>}
          <span>{fmtDate(post.publishedAt ?? post.updatedAt)}</span>
          <span>· {readingMinutes(post.content)} min read</span>
          {post.updatedAt > (post.publishedAt ?? post.updatedAt) && post.publishedAt && post.updatedAt.getTime() - post.publishedAt.getTime() > 60_000 && <span>· updated {fmtDate(post.updatedAt)}</span>}
        </div>
        <h1 style={{ textTransform: "none", fontFamily: "var(--font-body)", letterSpacing: "-0.02em", fontWeight: 800, margin: "16px 0 20px" }}>{post.title}</h1>
        {(() => {
          const byline = <><Avatar name={post.author.name} src={post.author.avatarUrl} size="md" /><span><b style={{ color: "var(--fg)" }}>{post.author.name}</b><br /><span className="small muted">Author</span></span></>;
          return post.author.slug
            ? <Link href={`/members/${post.author.slug}`} className="row" style={{ gap: 12, marginBottom: 28 }}>{byline}</Link>
            : <div className="row" style={{ gap: 12, marginBottom: 28 }}>{byline}</div>;
        })()}
        {post.coverUrl && <Cover src={post.coverUrl} alt={`${post.title} cover image`} />}
        <Markdown>{post.content}</Markdown>

        {post.references.length > 0 && (
          <section style={{ marginTop: 40 }} aria-labelledby="refs">
            <h2 id="refs" className="label-head">References</h2>
            <ol className="small list-decimal" style={{ paddingLeft: 20 }}>
              {post.references.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="link">{r.title}</a></li>)}
            </ol>
          </section>
        )}
        {post.author.slug && (
          <aside className="author-bio" aria-label="About the author">
            <Avatar name={post.author.name} src={post.author.avatarUrl} size="lg" />
            <div>
              <p className="label-mono">Written by</p>
              <Link href={`/members/${post.author.slug}`} className="author-bio-name">{post.author.name}</Link>
              {post.author.bio && <p className="small muted">{post.author.bio}</p>}
            </div>
          </aside>
        )}
        {post.tags.length > 0 && <div className="chips post-tags">{post.tags.map((t) => <Link key={t.slug} href={`/insights?tag=${t.slug}`} className="chip">#{t.name}</Link>)}</div>}

        <div className="row post-actions">
          {post.isOwner && <Link href={`/insights/edit/${post.id}`} className="btn sm">Edit article</Link>}
          {published && <ReportButton type="post" id={post.id} signedIn={!!viewer?.perms.has("report.create")} />}
          {canModerate && published && (
            <>
              <Act url={`/api/admin/posts/${post.id}/moderate`} body={{ action: post.featured ? "unfeature" : "feature" }}>{post.featured ? "Unfeature" : "Feature"}</Act>
              <Act url={`/api/admin/posts/${post.id}/moderate`} body={{ action: "remove" }} promptReason="Reason for removing this article (the author will be emailed):" className="btn sm danger">Remove</Act>
            </>
          )}
          {canModerate && post.status === "removed" && <Act url={`/api/admin/posts/${post.id}/moderate`} body={{ action: "restore" }}>Restore</Act>}
        </div>

        {published && (
          <section id="discussion" style={{ marginTop: 56 }} aria-labelledby="disc-h">
            <h2 id="disc-h" style={{ fontSize: "1.1rem" }}>Questions &amp; discussion · {discussion.total}</h2>
            <Discussion
              postId={post.id}
              nodes={JSON.parse(JSON.stringify(discussion.nodes))}
              canParticipate={!!viewer?.perms.has("discussion.participate")}
              canReport={!!viewer?.perms.has("report.create")}
              signedIn={!!viewer}
              verified={!!viewer?.emailVerified}
              canModerate={!!viewer?.perms.has("discussion.moderate")}
              postHref={`/insights/${post.slug}`}
            />
          </section>
        )}
      </div>

      {related.length > 0 && (
        <section style={{ marginTop: 72 }} aria-labelledby="rel">
          <h2 id="rel" className="label-mono related-h">Related articles</h2>
          <div className="grid c3 related-grid">{related.map((p) => <PostCard key={p.id} post={p} />)}</div>
        </section>
      )}
    </article>
  );
}
