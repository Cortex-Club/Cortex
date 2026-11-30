"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, X } from "@phosphor-icons/react";

/**
 * An event album: a masonry of photos, and a full-screen viewer on click. The viewer is a native <dialog> (focus
 * trap, Esc to close); arrow keys, the side buttons or a swipe move between photos. Each photo keeps its #pN anchor,
 * so a link to /memories/<slug>#p3 opens straight on that photo.
 */
export function AlbumGallery({ photos, title }: { photos: string[]; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);
  const n = photos.length;

  const open = useCallback((k: number) => { setI(k); dialog.current?.showModal(); }, []);
  const step = useCallback((d: number) => setI((k) => (k === null ? k : (k + d + n) % n)), [n]);

  useEffect(() => {
    const m = /^#p(\d+)$/.exec(location.hash);
    if (m && +m[1] >= 1 && +m[1] <= n) open(+m[1] - 1);
  }, [n, open]);

  useEffect(() => {
    if (i === null) return;
    history.replaceState(null, "", `#p${i + 1}`); // the address bar follows the photo, without adding history entries
    for (const d of [1, -1]) new Image().src = photos[(i + d + n) % n]; // the neighbours load early so stepping feels instant
  }, [i, n, photos]);

  const close = () => { setI(null); history.replaceState(null, "", location.pathname + location.search); };

  return (
    <>
      <div className="alb">
        {photos.map((src, k) => (
          <button key={src + k} id={`p${k + 1}`} type="button" className="alb-photo" onClick={() => open(k)} aria-label={`Open photo ${k + 1} of ${n}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`${title}, photo ${k + 1}`} loading={k < 6 ? "eager" : "lazy"} />
            <span className="alb-n" aria-hidden="true">{String(k + 1).padStart(2, "0")}</span>
          </button>
        ))}
      </div>

      <dialog ref={dialog} className="lbx" aria-label={`${title}: photo viewer`} onClose={close}
        onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); }}
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
        }}>
        {i !== null && (
          <>
            <div className="lbx-bar">
              <span className="lbx-count">{String(i + 1).padStart(2, "0")} <i>/</i> {String(n).padStart(2, "0")}</span>
              <span className="lbx-title">{title}</span>
              <a className="lbx-btn" href={photos[i]} target="_blank" rel="noopener" aria-label="Open the original image in a new tab"><ArrowUpRight size={18} /></a>
              <button type="button" className="lbx-btn" onClick={() => dialog.current?.close()} aria-label="Close" autoFocus><X size={18} /></button>
            </div>
            <figure className="lbx-stage">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={photos[i]} src={photos[i]} alt={`${title}, photo ${i + 1} of ${n}`} />
            </figure>
            {n > 1 && (
              <>
                <button type="button" className="lbx-nav prev" onClick={() => step(-1)} aria-label="Previous photo"><ArrowLeft size={20} /></button>
                <button type="button" className="lbx-nav next" onClick={() => step(1)} aria-label="Next photo"><ArrowRight size={20} /></button>
              </>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
