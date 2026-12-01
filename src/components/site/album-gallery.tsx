"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { ArrowLeft, ArrowRight, ArrowUpRight, X } from "@phosphor-icons/react";

const spring = { type: "spring", stiffness: 350, damping: 35, mass: 1 } as const;

/**
 * An event album: a masonry of photos, and a full-screen viewer on click. The tapped photo flies out of the grid into
 * the viewer and back again when it closes (a shared-element transition, motion's layoutId). In the viewer, drag a
 * photo up or down to dismiss it, sideways (or arrow keys, or the buttons) to move between photos.
 * The viewer is a native <dialog> (focus trap, Esc, focus back on the thumbnail). Each photo keeps its #pN anchor, so /memories/<slug>#p3 opens straight on that photo.
 */
export function AlbumGallery({ photos, title }: { photos: string[]; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState<number | null>(null);
  const [from, setFrom] = useState<number | null>(null); // the tapped photo: only it flies between grid and viewer
  const [dir, setDir] = useState(0);
  const n = photos.length;

  const open = useCallback((k: number) => { setFrom(k); setDir(0); setI(k); dialog.current?.showModal(); }, []);
  const step = useCallback((d: number) => { setDir(d); setI((k) => (k === null ? k : (k + d + n) % n)); }, [n]);
  // Closing is instant (the page is usable at once); the tapped photo then flies back into the grid on the page.
  const close = useCallback(() => { if (dialog.current?.open) dialog.current.close(); }, []);
  const closed = () => { setI(null); history.replaceState(null, "", location.pathname + location.search); };

  useEffect(() => {
    const m = /^#p(\d+)$/.exec(location.hash);
    if (m && +m[1] >= 1 && +m[1] <= n) open(+m[1] - 1);
  }, [n, open]);

  useEffect(() => {
    if (i === null) return;
    history.replaceState(null, "", `#p${i + 1}`); // the address bar follows the photo, without adding history entries
    for (const d of [1, -1]) new Image().src = photos[(i + d + n) % n]; // the neighbours load early so stepping feels instant
  }, [i, n, photos]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="alb">
        {photos.map((src, k) => (
          <motion.button key={src + k} id={`p${k + 1}`} type="button" className="alb-photo" onClick={() => open(k)} aria-label={`Open photo ${k + 1} of ${n}`}
            whileHover="hover" whileTap="tap">
            <motion.img layoutId={`alb-${k}`} src={src} alt={`${title}, photo ${k + 1}`} loading={k < 6 ? "eager" : "lazy"} draggable={false}
              variants={{ hover: { scale: 1.03 }, tap: { scale: 0.97 } }} transition={spring} />
            <span className="alb-n" aria-hidden="true">{String(k + 1).padStart(2, "0")}</span>
          </motion.button>
        ))}
      </div>

      <dialog ref={dialog} className="lbx" aria-label={`${title}: photo viewer`}
        onClose={closed}
        onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); }}>
        {i !== null && (
            <motion.div key="viewer" className="lbx-in">
              <motion.div className="lbx-bg" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} />
              <motion.div className="lbx-bar" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.05 }}>
                <span className="lbx-count">{String(i + 1).padStart(2, "0")} <i>/</i> {String(n).padStart(2, "0")}</span>
                <span className="lbx-title">{title}</span>
                <a className="lbx-btn" href={photos[i]} target="_blank" rel="noopener" aria-label="Open the original image in a new tab"><ArrowUpRight size={18} /></a>
                <button type="button" className="lbx-btn" onClick={close} aria-label="Close" autoFocus><X size={18} /></button>
              </motion.div>
              <div className="lbx-stage" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
                <motion.img key={i} src={photos[i]} alt={`${title}, photo ${i + 1} of ${n}`} draggable={false}
                  layoutId={i === from ? `alb-${i}` : undefined}
                  initial={i === from ? false : { opacity: 0, x: dir * 60 }} animate={{ opacity: 1, x: 0 }}
                  transition={spring}
                  drag dragDirectionLock dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }} dragElastic={0.7}
                  dragMomentum={false} dragTransition={{ bounceStiffness: 600, bounceDamping: 40 }}
                  onPointerDown={(e) => {
                    // Decided on release (anywhere: the pointer may have left the photo), not on the drag's end frame,
                    // so closing or stepping is instant.
                    const x = e.clientX, y = e.clientY, t = e.timeStamp;
                    window.addEventListener("pointerup", (u) => {
                      const dx = u.clientX - x, dy = u.clientY - y, speed = (Math.abs(dy) / Math.max(1, u.timeStamp - t)) * 1000;
                      if (Math.abs(dy) > 100 || (Math.abs(dy) > 30 && speed > 500)) close();
                      else if (n > 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
                    }, { once: true });
                  }} />
              </div>
              {n > 1 && (
                <motion.div className="lbx-navs" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
                  <button type="button" className="lbx-nav prev" onClick={() => step(-1)} aria-label="Previous photo"><ArrowLeft size={20} /></button>
                  <button type="button" className="lbx-nav next" onClick={() => step(1)} aria-label="Next photo"><ArrowRight size={20} /></button>
                </motion.div>
              )}
            </motion.div>
        )}
      </dialog>
    </MotionConfig>
  );
}
