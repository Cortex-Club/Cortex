/**
 * Runs `setup` once the page's server-rendered content has hydrated, and returns a cleanup for useEffect.
 *
 * Effects in the root layout run as soon as the layout hydrates, but page segments streamed behind
 * loading.tsx can hydrate later. Writing attributes or styles onto that DOM first is a hydration mismatch.
 * On a first load this waits for the document to finish loading and then for an idle main thread,
 * since React's queued hydration work runs before idle callbacks. After a client-side navigation the
 * document is already complete and React renders (not hydrates) the page, so the wait is one idle tick.
 */
export function whenHydrated(setup: () => (() => void) | void): () => void {
  let cleanup: (() => void) | void;
  let idle = 0;
  const hasIdle = "requestIdleCallback" in window;
  const run = () => { idle = 0; cleanup = setup(); };
  const start = () => { idle = hasIdle ? requestIdleCallback(run) : window.setTimeout(run, 50); };

  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });

  return () => {
    window.removeEventListener("load", start);
    if (idle) (hasIdle ? cancelIdleCallback(idle) : window.clearTimeout(idle));
    cleanup?.();
  };
}
