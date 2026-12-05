import type { CSSProperties } from "react";
import { MazeC } from "@/components/brand/logo";

type AlbumCoverProps = { title: string; date: string; venue: string | null; type: string; slug: string };
type CoverStyle = CSSProperties & {
  "--album-glow-x": string;
  "--album-glow-y": string;
  "--album-grid-size": string;
  "--album-mark-rotation": string;
  "--album-mark-offset": string;
};

function hashSlug(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/** A theme-aware cover made only from the event's own text and the CORTEX mark. */
export function AlbumCover({ title, date, venue, type, slug }: AlbumCoverProps) {
  const hash = hashSlug(slug);
  const style: CoverStyle = {
    "--album-glow-x": `${35 + (hash % 31)}%`,
    "--album-glow-y": `${23 + ((hash >>> 5) % 27)}%`,
    "--album-grid-size": `${22 + ((hash >>> 10) % 9)}px`,
    "--album-mark-rotation": `${((hash >>> 15) % 7) - 3}deg`,
    "--album-mark-offset": `${((hash >>> 19) % 9) - 4}px`,
  };

  return (
    <div className="album-cover" style={style}>
      <span className="album-cover-grid" aria-hidden="true" />
      <span className="album-cover-glow" aria-hidden="true" />
      <span className="album-cover-type">{type}</span>
      <div className="album-cover-content">
        <span className="album-cover-mark" aria-hidden="true"><MazeC /></span>
        <span className="album-cover-title">{title}</span>
        <span className="album-cover-date">{date.toLocaleUpperCase()}</span>
        {venue?.trim() && <span className="album-cover-venue">{venue}</span>}
      </div>
    </div>
  );
}
