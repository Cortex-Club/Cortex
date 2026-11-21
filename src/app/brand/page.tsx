import type { Metadata } from "next";
import { MazeC, Wordmark } from "@/components/brand/logo";
import { PageHead } from "@/components/ui/page-head";
import { SiteFooter } from "@/components/site/footer";

export const metadata: Metadata = { title: "Brand", description: "CORTEX identity, visual system and brand assets." };

export default function BrandPage() {
  return (
    <>
      <PageHead eyebrow="Identity" title="CORTEX brand">The labyrinth is the first letter of the wordmark: it replaces the typographic C and is never shown beside an unchanged one.</PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <div className="grid c2">
          <div className="card" style={{ background: "#090909", color: "#f5f5f5", display: "grid", placeItems: "center", minHeight: 220 }}>
            <Wordmark className="" accent />
          </div>
          <div className="card" style={{ background: "#fff", color: "#090909", display: "grid", placeItems: "center", minHeight: 220 }}>
            <Wordmark />
          </div>
        </div>
        <div className="row" style={{ marginTop: 32, gap: 32 }}>
          <MazeC className="mono-c" title="CORTEX labyrinth mark" />
        </div>
        <style>{`.brand-big .wordmark{--wm:4rem} .card .wordmark{--wm:3.4rem} .card .wordmark,.card .wordmark .wm-c{color:inherit} .row .mono-c{width:96px;height:auto}`}</style>
      </div>
      <SiteFooter />
    </>
  );
}
