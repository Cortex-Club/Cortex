"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import { CoverflowCarousel, type CoverflowSlide } from "../ui/coverflow-carousel";
import { SplitTitle } from "../motion/reveal";

type Division = { id: string; slug: string; name: string; tagline: string | null; description: string | null };

// Divisions have no artwork of their own yet, so each gets a fitting stock image in order.
const IMAGES = [
  { id: "1677442136019-21780ecad995", alt: "Abstract render of a glowing neural network" },
  { id: "1518770660439-4636190af475", alt: "Close-up of a circuit board" },
  { id: "1555949963-aa79dcee981c", alt: "Code on a monitor in a dark room" },
  { id: "1485827404703-89b55fcc595e", alt: "White humanoid robot looking ahead" },
  { id: "1526374965328-7f61d4dc18c5", alt: "Columns of green code on a black screen" },
];
const img = (id: string) => `https://images.unsplash.com/photo-${id}?w=640&h=640&fit=crop&q=70&auto=format`;
// The ring needs enough cards to read as a ring; with only a few divisions they repeat around it.
const MIN_CARDS = 8;

/** Divisions as a slowly turning coverflow ring; the caption follows whichever division is in front. */
export function Divisions({ title, blurb, divisions }: { title: string; blurb: string; divisions: Division[] }) {
  const [front, setFront] = useState(0);
  const onSelectedChange = useCallback((i: number) => setFront(i), []);

  const slides = useMemo<CoverflowSlide[]>(() => {
    if (!divisions.length) return [];
    const total = Math.max(MIN_CARDS, divisions.length);
    return Array.from({ length: total }, (_, i) => {
      const d = divisions[i % divisions.length];
      const image = IMAGES[(i % divisions.length) % IMAGES.length];
      return { src: img(image.id), alt: `${d.name}: ${image.alt}`, label: d.name };
    });
  }, [divisions]);

  const d = divisions.length ? divisions[front % divisions.length] : null;

  return (
    <section className="section divisions" id="divisions" data-scene="divisions" aria-labelledby="div-h">
      <div className="container">
        <div className="div-head">
          <SplitTitle id="div-h" text={title} />
          <p className="muted">{blurb}</p>
        </div>
      </div>
      {slides.length ? (
        <>
          <CoverflowCarousel
            slides={slides}
            label="CORTEX divisions"
            autoRotate={0.09}
            cardWidth="clamp(200px, 26vw, 340px)"
            rotate={40}
            showNavigation
            onSelectedChange={onSelectedChange}
          />
          {d && (
            <div className="container">
              <div key={d.id} className="div-caption cf-caption">
                <h3>{d.name}</h3>
                {d.tagline && <p className="div-tagline">{d.tagline}</p>}
                {d.description && <p className="muted">{d.description}</p>}
                <Link className="link" href={`/members?division=${d.slug}`}>View members <ArrowUpRight size={14} /></Link>
              </div>
            </div>
          )}
        </>
      ) : <div className="container"><div className="empty">Divisions will appear here once they are announced.</div></div>}
    </section>
  );
}
