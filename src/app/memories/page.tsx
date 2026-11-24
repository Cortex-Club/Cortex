import type { Metadata } from "next";
import { listMemories } from "@/server/memories";
import { PageHead } from "@/components/ui/page-head";
import { MemoryShelf } from "@/components/home/memory-shelf";
import { SiteFooter } from "@/components/site/footer";

export const metadata: Metadata = { title: "Memories", description: "Photos from CORTEX events: one album per event." };
export const dynamic = "force-dynamic";

export default async function MemoriesPage() {
  const memories = await listMemories();
  return (
    <>
      <PageHead kind="events" eyebrow="Archive" title="Memories">
        One album per event, newest first. Hover a photo to bring it into colour.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        {memories.length ? <MemoryShelf memories={memories} layout="grid" /> : <div className="empty">Photos from past events will appear here.</div>}
      </div>
      <SiteFooter />
    </>
  );
}
