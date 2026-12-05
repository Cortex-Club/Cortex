"use client";

import Link from "next/link";
import type { Memory } from "@/server/memories";
import { AlbumCover } from "./album-cover";

/** Every event album gets a responsive, generated cover; gallery images stay inside the album. */
export function MemoryShelf({ memories, layout = "row" }: { memories: Memory[]; layout?: "row" | "grid" | "slide" }) {
  return (
    <ul className={`ps ps-${layout}`} role="list">
      {memories.map((m) => (
        <li key={m.slug} className="ps-item">
          <Link href={`/memories/${m.slug}`} className="ps-card" aria-label={`${m.title}, ${m.category}, ${m.date}${m.venue ? `, ${m.venue}` : ""}. ${m.photos.length} ${m.photos.length === 1 ? "photo" : "photos"}.`}>
            <span className="ps-frame">
              <AlbumCover title={m.title} date={m.date} venue={m.venue} type={m.category} slug={m.slug} />
            </span>
            <span className="ps-bottom">
              <span className="ps-title">{m.title}</span>
              <span className="ps-count">{m.photos.length} {m.photos.length === 1 ? "photo" : "photos"} <span aria-hidden="true">→</span></span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

