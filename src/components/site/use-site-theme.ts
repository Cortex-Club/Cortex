"use client";

import { useEffect, useState } from "react";

/** The site theme (data-theme on <html>), kept live as the toggle flips it. Starts "dark" to match the server render. */
export function useSiteTheme(): "dark" | "light" {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.dataset.theme === "light" ? "light" : "dark");
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return theme;
}

// The brand red, from the shadow's edge to the hottest point of the glow.
export const DARK = ["#3a0710", "#a50e26", "#ef2b47", "#ff8a98", "#ffe6ea"];
export const LIGHT = ["#f6c9cf", "#ef2b47", "#c8102e", "#6e0a19"];

/** Site theme plus the mono font's real family name for the canvas. */
export function useCanvasTheme() {
  const light = useSiteTheme() === "light";
  const [font, setFont] = useState("ui-monospace, monospace");
  useEffect(() => setFont(getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim() || "ui-monospace, monospace"), []);
  return { light, font };
}
