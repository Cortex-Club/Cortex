import type { ReactNode } from "react";
import { SplitTitle, Reveal } from "../motion/reveal";
import type { SceneName } from "../scene/background";

type Kind = "default" | "events" | "teams" | "problems" | "learning" | "research" | "insights" | "members";
const SCENE: Record<Kind, SceneName> = { default: "page", events: "events", teams: "team", problems: "explore", learning: "divisions", research: "about", insights: "explore", members: "team" };
/** Section numbers for the index tag, so every inner page reads like a chapter of one publication. */
const INDEX: Partial<Record<Kind, string>> = { events: "01", learning: "02", insights: "03", research: "04", problems: "05", teams: "06", members: "07" };

export type HeadStat = { value: string | number; label: string };

/**
 * Inner-page header. The title rises word by word, the backdrop switches to the page's scene, and an optional row of
 * large mono figures (`stats`) gives each page its own at-a-glance summary.
 */
export function PageHead({ eyebrow, title, children, actions, stats, kind = "default" }: { eyebrow?: string; title: string; children?: ReactNode; actions?: ReactNode; stats?: HeadStat[]; kind?: Kind }) {
  const index = INDEX[kind];
  return (
    <header className="page-head" data-scene={SCENE[kind]}>
      <div className="container">
        <div className="page-head-inner">
          <div className="page-head-copy">
            {eyebrow && <p className="eyebrow">{index && <span className="page-head-index">{index} /</span>}{eyebrow}</p>}
            <SplitTitle as="h1" text={title} />
            {children && <Reveal delay={0.15}><p className="page-head-lede">{children}</p></Reveal>}
          </div>
          {actions && <Reveal delay={0.25} className="page-head-actions">{actions}</Reveal>}
        </div>
        {stats && stats.length > 0 && (
          <Reveal delay={0.3}>
            <dl className="page-head-stats">
              {stats.map((s) => (
                <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>
              ))}
            </dl>
          </Reveal>
        )}
        <div className="page-head-rule" aria-hidden="true" />
      </div>
    </header>
  );
}
