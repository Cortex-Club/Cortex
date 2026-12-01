import Link from "next/link";
import { ArrowUpRight, Cpu, Cube, Code } from "@phosphor-icons/react/dist/ssr";
import { isPlaceholder } from "@/lib/constants";
import { Reveal, SplitTitle } from "../motion/reveal";
import { DivisionStory } from "./division-story";

type Division = { id: string; slug: string; name: string; tagline: string | null; description: string | null; _count: { profiles: number; roadmaps: number } };
const ICONS = [Cpu, Cube, Code];

/**
 * Divisions as panels. The top is a drawing plate: the division's mark large, in thin line, on a dot grid with corner
 * ticks. Below, the name, its copy and a ruled line of real figures. A spotlight follows the cursor across the grid.
 * Stand-in copy (taglines and descriptions not supplied yet) is left out.
 */
export function Divisions({ title, blurb, divisions }: { title: string; blurb: string; divisions: Division[] }) {
  return (
    <section className="section divisions" id="divisions" data-scene="divisions" aria-labelledby="div-h">
      <div className="container">
        <div className="div-intro">
          <SplitTitle id="div-h" text={title} />
          {!isPlaceholder(blurb) && <Reveal><p className="muted">{blurb}</p></Reveal>}
        </div>
        <div className="div-grid">
          {divisions.map((d, i) => {
            const Icon = ICONS[i % ICONS.length];
            const facts = [
              { n: d._count.profiles, one: "member", many: "members" },
              { n: d._count.roadmaps, one: "roadmap", many: "roadmaps" },
            ].filter((f) => f.n > 0);
            return (
              <Reveal as="article" key={d.id} delay={i * 0.08} className="div-panel">
                <Link href={`/members?division=${d.slug}`} className="div-link" aria-label={`${d.name}: view members`}>
                  <span className="div-plate" aria-hidden="true">
                    <i className="tk tl" /><i className="tk tr" /><i className="tk bl" /><i className="tk br" />
                    <span className="div-plate-k">Division</span>
                    <Icon className="div-art" size={96} weight="thin" />
                  </span>
                  <span className="div-body">
                    <h3>{d.name}</h3>
                    {!isPlaceholder(d.tagline) && <span className="div-tagline">{d.tagline}</span>}
                    {!isPlaceholder(d.description) && <span className="div-desc">{d.description}</span>}
                    <span className="div-foot">
                      {facts.length > 0 && (
                        <span className="div-facts">
                          {facts.map((f) => <span key={f.one}><b>{f.n}</b>{f.n === 1 ? f.one : f.many}</span>)}
                        </span>
                      )}
                      <span className="div-go">View members <ArrowUpRight size={14} aria-hidden="true" /></span>
                    </span>
                  </span>
                </Link>
              </Reveal>
            );
          })}
        </div>
        {/* Phones: the divisions one at a time on a scroll-driven line (division-story.tsx). */}
        <div className="div-phone">
          <DivisionStory divisions={divisions.map((d) => ({ id: d.id, slug: d.slug, name: d.name,
            tagline: isPlaceholder(d.tagline) ? null : d.tagline, description: isPlaceholder(d.description) ? null : d.description }))} />
        </div>
      </div>
    </section>
  );
}
