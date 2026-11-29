import type { ReactNode } from "react";
import { SplitTitle, Reveal } from "../motion/reveal";
import type { SceneName } from "../scene/background";
import { Breadcrumbs } from "../seo/breadcrumbs";

type Kind = "default" | "events" | "teams" | "problems" | "learning" | "research" | "insights" | "members";
const SCENE: Record<Kind, SceneName> = { default: "page", events: "events", teams: "team", problems: "explore", learning: "divisions", research: "about", insights: "explore", members: "team" };
/**
 * Inner-page header. The title rises word by word and the backdrop switches to the page's scene.
 */
export function PageHead({ eyebrow, title, children, actions, kind = "default", crumbs }: { eyebrow?: string; title: string; children?: ReactNode; actions?: ReactNode; kind?: Kind; crumbs?: [string, string][] }) {
  return (
    <header className="page-head" data-scene={SCENE[kind]}>
      <div className="container">
        <div className="page-head-inner">
          <div className="page-head-copy">
            {crumbs && <Breadcrumbs trail={crumbs} />}
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <SplitTitle as="h1" text={title} />
            {children && <Reveal delay={0.15}><p className="page-head-lede">{children}</p></Reveal>}
          </div>
          {actions && <Reveal delay={0.25} className="page-head-actions">{actions}</Reveal>}
        </div>
        <div className="page-head-rule" aria-hidden="true" />
      </div>
    </header>
  );
}
