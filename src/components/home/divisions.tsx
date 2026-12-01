import { isPlaceholder } from "@/lib/constants";
import { Reveal, SplitTitle } from "../motion/reveal";
import { DivisionShowcase } from "./division-showcase";

type Division = { id: string; slug: string; name: string; tagline: string | null; description: string | null; _count: { profiles: number; roadmaps: number } };

/** The divisions section: heading and blurb, then the big-number showcase (division-showcase.tsx). Stand-in copy is left out. */
export function Divisions({ title, blurb, divisions }: { title: string; blurb: string; divisions: Division[] }) {
  return (
    <section className="section divisions" id="divisions" data-scene="divisions" aria-labelledby="div-h">
      <div className="container">
        <div className="div-intro">
          <SplitTitle id="div-h" text={title} />
          {!isPlaceholder(blurb) && <Reveal><p className="muted">{blurb}</p></Reveal>}
        </div>
        <DivisionShowcase divisions={divisions.map((d) => ({ id: d.id, slug: d.slug, name: d.name,
          tagline: isPlaceholder(d.tagline) ? null : d.tagline, description: isPlaceholder(d.description) ? null : d.description }))} />
      </div>
    </section>
  );
}
