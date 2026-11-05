"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const Background = dynamic(() => import("./background"), { ssr: false });

/** Loads the WebGL backdrop after hydration, only where it can run and motion is welcome. */
export function SceneMount() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ok = !!document.createElement("canvas").getContext("webgl2");
    if (!ok) return;
    const id = (window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200)))(() => setOn(true));
    return () => (window.cancelIdleCallback ?? window.clearTimeout)(id as number);
  }, []);
  return on ? <Background /> : null;
}
