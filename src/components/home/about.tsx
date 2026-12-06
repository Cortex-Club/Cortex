import { DEFAULT_ABOUT, isPlaceholder } from "@/lib/constants";
import { Reveal, SplitTitle } from "@/components/motion/reveal";

/** The About block: sticky statement on the left, principles scroll past on the right. Used on the homepage and /about. */
export function About({ about }: { about: typeof DEFAULT_ABOUT }) {
  const principles = ([["Mission", about.mission], ["Vision", about.vision], ["Philosophy", about.philosophy]] as const).filter(([, v]) => !isPlaceholder(v));
  return (
    <section className="section about" id="about" data-scene="about" aria-labelledby="about-h">
      <div className="container about-grid" data-lean={principles.length ? undefined : ""}>
        <div className="about-sticky">
          <SplitTitle id="about-h" text={about.heading} />
          <Reveal><p className="about-purpose">{about.purpose}</p></Reveal>
        </div>
        <div className="about-principles">
          {principles.map(([k, v], i) => (
            <Reveal key={k} delay={i * 0.05} className="principle">
              <h3>{k}</h3>
              <p>{v}</p>
            </Reveal>
          ))}
          <Reveal className="principle">
            <h3>What we do</h3>
            <ul className="about-activities">{about.activities.map((a) => <li key={a}>{a}</li>)}</ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
