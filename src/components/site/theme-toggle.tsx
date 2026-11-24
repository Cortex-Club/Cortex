"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "@phosphor-icons/react";

/** Light/dark switch. Shares the "cortex-theme" storage key with the main site. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  useEffect(() => setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark"), []);
  const toggle = () => {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "dark" ? "#09090a" : "#eeede9");
    try { localStorage.setItem("cortex-theme", next); } catch {}
    setTheme(next);
  };
  return (
    <button type="button" className="icon-btn theme-toggle" onClick={toggle} aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}>
      {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
    </button>
  );
}
