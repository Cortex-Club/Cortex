"use client";

import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const syncTheme = () => {
      const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
      setTheme(current);
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (meta) meta.content = current === "dark" ? "#090909" : "#f5f5f5";
    };
    syncTheme();
    window.addEventListener("cortex-theme-change", syncTheme);
    return () => window.removeEventListener("cortex-theme-change", syncTheme);
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    const root = document.documentElement;
    if (root.classList.contains("cortex-theme-transitioning")) return;
    const from = root.dataset.theme === "dark" ? "dark" : "light";
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.classList.add("cortex-theme-transitioning");
    window.dispatchEvent(new CustomEvent("cortex-theme-transition", { detail: { from, reduced: reduceMotion } }));
    const applyTheme = () => {
      root.dataset.theme = next;
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (meta) meta.content = next === "dark" ? "#090909" : "#f5f5f5";
      try { localStorage.setItem("cortex-theme", next); } catch {}
      window.dispatchEvent(new Event("cortex-theme-change"));
    };
    applyTheme();
    window.setTimeout(() => root.classList.remove("cortex-theme-transitioning"), reduceMotion ? 220 : 980);
  }

  return (
    <button type="button" className="icon-btn theme-btn" onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title="Toggle theme">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        {theme === "dark" ? (
          <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        )}
      </svg>
      <span className="lbl">{theme === "dark" ? "Dark" : "Light"}</span>
    </button>
  );
}
