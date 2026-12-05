import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { listPosts } from "@/server/posts";
import { FeaturedPostGrid, PostCardGrid, PostCardList } from "@/components/cards";
import { Empty, Pagination } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Articles", description: "Technical articles from CORTEX members on AI, machine learning and systems." };
export const dynamic = "force-dynamic";

type SP = { category?: string; tag?: string; page?: string };

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const page = Number(sp.page) || 1;
  const [res, featured] = await Promise.all([
    listPosts({ category: sp.category, tag: sp.tag, page }),
    page === 1 && !sp.category && !sp.tag ? listPosts({ featured: true, take: 3 }) : Promise.resolve(null),
  ]);
  const canWrite = !!viewer?.perms.has("blog.create");
  const writeAction = canWrite
    ? <Link href="/articles/write" className="btn primary">Write an article</Link>
    : <Link href="/join" className="btn">Write for CORTEX</Link>;
  // Featured posts are shown once, above: never again under Latest.
  const featuredPost = featured?.items[0] ?? null;
  const shown = new Set(featuredPost ? [featuredPost.id] : []);
  const latest = res.items.filter((p) => !shown.has(p.id));
  const latestGrid = latest.slice(0, 3);
  const moreArticles = latest.slice(3);

  return (
    <div className="container article-index" data-scene="explore">
      <h1 className="sr-only">Articles</h1>
      {featuredPost && (
        <section className="article-section" aria-labelledby="feat">
          <div className="article-section-heading">
            <h2 id="feat" className="article-section-label">Featured</h2>
            {writeAction}
          </div>
          <FeaturedPostGrid posts={[featuredPost]} />
        </section>
      )}

      {latest.length || !shown.size ? <>
        <section className="article-section" aria-labelledby="latest">
          <div className="article-section-heading">
            <h2 id="latest" className="article-section-label">{sp.category || sp.tag ? `${res.total} result${res.total === 1 ? "" : "s"}` : "Latest"}</h2>
            {!featured?.items.length && writeAction}
          </div>
          {latestGrid.length ? (
            <PostCardGrid posts={latestGrid} variant="latest" />
          ) : (
            <Empty>No articles match. <Link href="/articles" className="link">Clear filters</Link></Empty>
          )}
        </section>
        {moreArticles.length > 0 && <section className="article-section" aria-labelledby="more-articles">
          <div className="article-section-heading"><h2 id="more-articles" className="article-section-label">More articles</h2></div>
          <PostCardList posts={moreArticles} />
        </section>}
      </> : null}
      <Pagination page={res.page} pages={res.pages} base="/articles" params={{ category: sp.category, tag: sp.tag }} />
    </div>
  );
}
