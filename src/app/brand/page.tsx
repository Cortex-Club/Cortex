import type { Metadata } from "next";
import { SITE } from "@/lib/constants";
import { JsonLd, ORG, OTHER_NAMES, PROFILES, abs } from "@/components/seo/json-ld";
import { MazeC, Wordmark } from "@/components/brand/logo";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Brand", description: "The official identity of CORTEX, also known as The Cortex, Cortex Club and Cortex DCE: names, official links and logo." };

export default function BrandPage() {
  return (
    <>
      <PageHead eyebrow="Identity" title="CORTEX brand">The labyrinth is the first letter of the wordmark: it replaces the typographic C and is never shown beside an unchanged one.</PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <section className="idc" aria-labelledby="idc-h">
          <div className="idc-top"><MazeC className="idc-mark" /><span>Society ID</span></div>
          <h2 id="idc-h">CORTEX</h2>
          <p className="muted">The student AI society at Dronacharya College of Engineering (DCE), Gurugram.</p>
          <dl>
            <div><dt>Also known as</dt><dd>{OTHER_NAMES.join(", ")}</dd></div>
            <div><dt>Type</dt><dd>{SITE.descriptor}, open to every branch</dd></div>
            <div><dt>College</dt><dd>{SITE.institution}</dd></div>
            <div><dt>Location</dt><dd>Gurugram, Haryana, India</dd></div>
            <div><dt>Website</dt><dd><a className="link" href={abs("/")}>{new URL(abs("/")).host}</a></dd></div>
            <div><dt>Official profiles</dt><dd className="idc-links">{PROFILES.map((p) => <a key={p.label} className="link" href={p.url} rel="me noopener" target="_blank">{p.label}</a>)}</dd></div>
          </dl>
          <JsonLd data={{ "@type": "AboutPage", "@id": abs("/brand"), url: abs("/brand"), name: "CORTEX brand and identity", mainEntity: { "@id": ORG["@id"] } }} />
        </section>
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
    </>
  );
}
