import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { categoriesWithCounts, listPosts, popularTags } from "@/server/posts";
import { PostCard } from "@/components/cards";
import { Empty, FilterForm, Pagination } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Insights", description: "Technical articles from CORTEX members on AI, machine learning and systems." };
export const dynamic = "force-dynamic";

type SP = { q?: string; category?: string; tag?: string; page?: string };

export default async function InsightsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const page = Number(sp.page) || 1;
  const [res, cats, tags, featured] = await Promise.all([
    listPosts({ q: sp.q, category: sp.category, tag: sp.tag, page }),
    categoriesWithCounts(),
    popularTags(),
    page === 1 && !sp.q && !sp.category && !sp.tag ? listPosts({ featured: true, take: 2 }) : Promise.resolve(null),
  ]);
  const canWrite = !!viewer?.perms.has("blog.create");
  // Featured posts are shown once, above: never again under Latest.
  const shown = new Set(featured?.items.map((p) => p.id));
  const latest = res.items.filter((p) => !shown.has(p.id));

  return (
    <>
      <PageHead
        kind="insights"
        eyebrow="CORTEX Insights"
        title="Insights"
        actions={canWrite ? <Link href="/insights/write" className="btn primary">Write an article</Link> : <Link href="/join" className="btn">Write for CORTEX</Link>}
      >
        Technical writing from CORTEX Community members. Anyone can read; Learners can ask questions and reply.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <FilterForm action="/insights" active={!!(sp.q || sp.category || sp.tag)}>
          <div className="field grow"><label htmlFor="q">Search</label><input id="q" className="input" name="q" defaultValue={sp.q} placeholder="Search titles and content" /></div>
          <div className="field">
            <label htmlFor="category">Category</label>
            <select id="category" name="category" className="input" defaultValue={sp.category ?? ""}>
              <option value="">All categories</option>
              {cats.map((c) => <option key={c.id} value={c.slug}>{c.name} ({c.count})</option>)}
            </select>
          </div>
          {sp.tag && <input type="hidden" name="tag" value={sp.tag} />}
        </FilterForm>

        {tags.length > 0 && (
          <div className="chips" style={{ marginBottom: 28 }} aria-label="Popular tags">
            {sp.tag && <Link href="/insights" className="chip solid">#{sp.tag} ✕</Link>}
            {tags.filter((t) => t.slug !== sp.tag).map((t) => <Link key={t.slug} href={`/insights?tag=${t.slug}`} className="chip">#{t.name}</Link>)}
          </div>
        )}

        {featured && featured.items.length > 0 && (
          <section aria-labelledby="feat" style={{ marginBottom: 44 }}>
            <h2 id="feat" className="label-head">Featured</h2>
            <div className="grid c2">{featured.items.map((p) => <PostCard key={p.id} post={p} />)}</div>
          </section>
        )}

        {latest.length || !shown.size ? <>
          <h2 className="label-head">{sp.q || sp.category || sp.tag ? `${res.total} result${res.total === 1 ? "" : "s"}` : "Latest"}</h2>
          {latest.length ? (
            <div className="grid c3">{latest.map((p) => <PostCard key={p.id} post={p} />)}</div>
          ) : (
            <Empty>No articles match. <Link href="/insights" className="link">Clear filters</Link></Empty>
          )}
        </> : null}
        <Pagination page={res.page} pages={res.pages} base="/insights" params={{ q: sp.q, category: sp.category, tag: sp.tag }} />
      </div>
    </>
  );
}
