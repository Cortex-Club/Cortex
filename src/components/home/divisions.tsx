import Link from "next/link";
import { ArrowUpRight, Cpu, Cube, Code } from "@phosphor-icons/react/dist/ssr";
import { isPlaceholder } from "@/lib/constants";
import { Reveal, SplitTitle } from "../motion/reveal";

type Division = { id: string; slug: string; name: string; tagline: string | null; description: string | null };
const ICONS = [Cpu, Cube, Code];

/** Divisions as a grid of panels. Stand-in copy (taglines and descriptions not supplied yet) is left out. */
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
            return (
              <Reveal as="article" key={d.id} delay={i * 0.06} className="div-panel">
                <Icon size={40} weight="thin" className="div-icon" aria-hidden="true" />
                <div>
                  <h3>{d.name}</h3>
                  {!isPlaceholder(d.tagline) && <p className="div-tagline">{d.tagline}</p>}
                  {!isPlaceholder(d.description) && <p className="muted">{d.description}</p>}
                </div>
                <Link className="link" href={`/members?division=${d.slug}`}>View members <ArrowUpRight size={14} /></Link>
                <span className="div-ghost" aria-hidden="true">{d.name.split(" ").pop()}</span>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
