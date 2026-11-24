"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { LOADER_DONE } from "../site/loader-event";

const Background = dynamic(() => import("./background"), { ssr: false });

/** Loads the WebGL backdrop after hydration, only where it can run and motion is welcome. */
export function SceneMount() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Data saver or a weak device: the shader costs more battery and jank than it is worth.
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    if (nav.connection?.saveData || (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2) return;
    const ok = !!document.createElement("canvas").getContext("webgl2");
    if (!ok) return;
    // Compiling the shader stalls the main thread for a moment: never start it while the opening animation plays.
    let id = 0;
    const start = () => { id = (window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200)))(() => setOn(true)) as number; };
    if (document.documentElement.dataset.loader === "1") window.addEventListener(LOADER_DONE, start, { once: true });
    else start();
    return () => { window.removeEventListener(LOADER_DONE, start); (window.cancelIdleCallback ?? window.clearTimeout)(id); };
  }, []);
  return on ? <Background /> : null;
}
