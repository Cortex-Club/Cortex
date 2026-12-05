import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { listPosts } from "@/server/posts";
import { FeaturedPostGrid, PostCardGrid, PostCardList } from "@/components/cards";
import { Empty, FilterForm, Pagination } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Articles", description: "Technical articles from CORTEX members on AI, machine learning and systems." };
export const dynamic = "force-dynamic";

type SP = { q?: string; category?: string; tag?: string; page?: string };

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const page = Number(sp.page) || 1;
  const [res, featured] = await Promise.all([
    listPosts({ q: sp.q, category: sp.category, tag: sp.tag, page }),
    page === 1 && !sp.q && !sp.category && !sp.tag ? listPosts({ featured: true, take: 3 }) : Promise.resolve(null),
  ]);
  const canWrite = !!viewer?.perms.has("blog.create");
  // Featured posts are shown once, above: never again under Latest.
  const shown = new Set(featured?.items.map((p) => p.id));
  const latest = res.items.filter((p) => !shown.has(p.id));
  const latestGrid = latest.slice(0, 3);
  const moreArticles = latest.slice(3);

  return (
    <>
      <PageHead
        kind="insights"
        eyebrow="CORTEX Articles"
        title="Articles"
        actions={canWrite ? <Link href="/articles/write" className="btn primary">Write an article</Link> : <Link href="/join" className="btn">Write for CORTEX</Link>}
      >
        Technical writing from CORTEX Community members. Anyone can read; Learners can ask questions and reply.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <FilterForm action="/articles" active={!!(sp.q || sp.category || sp.tag)} showToggle={false}>
          <div className="field grow"><label htmlFor="q">Search</label><input id="q" className="input" name="q" defaultValue={sp.q} placeholder="Search titles and content" /></div>
          {sp.category && <input type="hidden" name="category" value={sp.category} />}
          {sp.tag && <input type="hidden" name="tag" value={sp.tag} />}
        </FilterForm>

        {featured && featured.items.length > 0 && (
          <section className="article-section" aria-labelledby="feat">
            <h2 id="feat" className="article-section-label">Featured</h2>
            <FeaturedPostGrid posts={featured.items} />
          </section>
        )}

        {latest.length || !shown.size ? <>
          <section className="article-section" aria-labelledby="latest">
            <h2 id="latest" className="article-section-label">{sp.q || sp.category || sp.tag ? `${res.total} result${res.total === 1 ? "" : "s"}` : "Latest"}</h2>
            {latestGrid.length ? (
              <PostCardGrid posts={latestGrid} variant="latest" />
            ) : (
              <Empty>No articles match. <Link href="/articles" className="link">Clear filters</Link></Empty>
            )}
          </section>
          {moreArticles.length > 0 && <section className="article-section" aria-labelledby="more-articles">
            <h2 id="more-articles" className="article-section-label">More articles</h2>
            <PostCardList posts={moreArticles} />
          </section>}
        </> : null}
        <Pagination page={res.page} pages={res.pages} base="/articles" params={{ q: sp.q, category: sp.category, tag: sp.tag }} />
      </div>
    </>
  );
}
