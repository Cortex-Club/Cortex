"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { ArrowUpRight } from "@phosphor-icons/react";
import { SplitTitle } from "../motion/reveal";

type Division = { id: string; slug: string; name: string; tagline: string | null; description: string | null };

// Divisions have no artwork of their own yet, so the gallery is stock imagery of the work.
const IMAGES = [
  "1677442136019-21780ecad995", "1518770660439-4636190af475", "1555949963-aa79dcee981c",
  "1485827404703-89b55fcc595e", "1526374965328-7f61d4dc18c5", "1451187580459-43490279c0fa",
  "1550751827-4bd374c3f58b", "1504639725590-34d0984388bd", "1517694712202-14dd9538aa97",
  "1531297484001-80022131f5a1", "1620712943543-bcc4688e7485", "1558494949-ef010cbdcc31",
];
const img = (id: string) => `https://images.unsplash.com/photo-${id}?w=600&h=800&fit=crop&q=70&auto=format`;
// Each column drifts at its own speed while the gallery crosses the viewport; `top` hides the start offset.
const COLUMNS = [
  { travel: "70vh", top: "-45%" },
  { travel: "115vh", top: "-95%" },
  { travel: "45vh", top: "-45%" },
  { travel: "105vh", top: "-75%" },
];

function Column({ images, y, top }: { images: string[]; y: MotionValue<string> | string; top: string }) {
  return (
    <motion.div className="pg-col" style={{ y, top }}>
      {images.map((id) => (
        <div key={id} className="pg-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img(id)} alt="" loading="lazy" />
        </div>
      ))}
    </motion.div>
  );
}

/** Divisions as an index, followed by a parallax gallery whose four columns move at different speeds. */
export function Divisions({ title, blurb, divisions }: { title: string; blurb: string; divisions: Division[] }) {
  const gallery = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: gallery, offset: ["start end", "end start"] });
  const y0 = useTransform(scrollYProgress, [0, 1], ["0vh", COLUMNS[0].travel]);
  const y1 = useTransform(scrollYProgress, [0, 1], ["0vh", COLUMNS[1].travel]);
  const y2 = useTransform(scrollYProgress, [0, 1], ["0vh", COLUMNS[2].travel]);
  const y3 = useTransform(scrollYProgress, [0, 1], ["0vh", COLUMNS[3].travel]);
  const ys = [y0, y1, y2, y3];

  return (
    <section className="section divisions" id="divisions" data-scene="divisions" aria-labelledby="div-h">
      <div className="container">
        <div className="div-head">
          <SplitTitle id="div-h" text={title} />
          <p className="muted">{blurb}</p>
        </div>
        {divisions.length ? (
          <ol className="div-list">
            {divisions.map((d, i) => (
              <li key={d.id}>
                <span className="label-mono">{String(i + 1).padStart(2, "0")}</span>
                <h3>{d.name}</h3>
                {d.tagline && <p className="div-tagline">{d.tagline}</p>}
                {d.description && <p className="muted">{d.description}</p>}
                <Link className="link" href={`/members?division=${d.slug}`}>View members <ArrowUpRight size={14} /></Link>
              </li>
            ))}
          </ol>
        ) : <div className="empty">Divisions will appear here once they are announced.</div>}
      </div>
      <div ref={gallery} className="pg" aria-hidden="true">
        {COLUMNS.map((c, i) => (
          <Column key={i} images={IMAGES.slice(i * 3, i * 3 + 3)} y={still ? "0vh" : ys[i]} top={still ? "0%" : c.top} />
        ))}
      </div>
    </section>
  );
}
