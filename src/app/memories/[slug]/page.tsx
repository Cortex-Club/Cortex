import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMemory } from "@/server/memories";
import { PageHead } from "@/components/ui/page-head";
import { SiteFooter } from "@/components/site/footer";
import { AlbumGallery } from "@/components/site/album-gallery";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const m = await getMemory((await params).slug);
  return m
    ? { title: `${m.title} · Memories`, description: `${m.photos.length} ${m.photos.length === 1 ? "photo" : "photos"} from ${m.title}, a CORTEX ${m.category.toLowerCase()} held on ${m.date} at Dronacharya College of Engineering.` }
    : { title: "Memories" };
}

/** One event's album: every photo in a masonry of columns; each opens in a full-screen viewer. */
export default async function MemoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const m = await getMemory((await params).slug);
  if (!m) notFound();
  return (
    <>
      <PageHead kind="events" crumbs={[["Memories", "/memories"]]} eyebrow={`${m.category} · ${m.date}`} title={m.title}
        actions={<Link href={`/events/${m.slug}`} className="btn">About the event</Link>}>
        {m.photos.length} {m.photos.length === 1 ? "photo" : "photos"}. <Link href="/memories" className="link">All memories</Link>
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <AlbumGallery photos={m.photos} title={m.title} />
      </div>
      <SiteFooter />
    </>
  );
}
