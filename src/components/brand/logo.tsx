import { MAZE_C } from "./maze-path";

/** The labyrinth "C". Drawn with currentColor so it follows the theme. */
export function MazeC({ className, title }: { className?: string; title?: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${MAZE_C.w} ${MAZE_C.h}`} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} focusable="false">
      {title ? <title>{title}</title> : null}
      <path d={MAZE_C.d} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

/**
 * The CORTEX wordmark. The labyrinth is the first letter: it replaces the typographic "C" rather than
 * sitting beside it, so the word still reads C-O-R-T-E-X.
 */
export function Wordmark({ className = "", accent = false, label = true }: { className?: string; accent?: boolean; label?: boolean }) {
  return (
    <span className={`wordmark ${className}`} role="img" aria-label={label ? "CORTEX" : undefined} aria-hidden={label ? undefined : true}>
      <MazeC className="wm-c" />
      <span className="wm-rest" aria-hidden="true">
        ORTE<span className={accent ? "wm-x accent" : "wm-x"}>X</span>
      </span>
    </span>
  );
}
