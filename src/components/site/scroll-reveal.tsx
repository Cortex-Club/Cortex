"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Adds a global reading-progress line and reversible viewport reveals to page content. */
export function ScrollReveal() {
  const path = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    const updateProgress = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        const max = Math.max(0, root.scrollHeight - window.innerHeight);
        const progress = max ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
        root.style.setProperty("--page-progress", `${progress}%`);
        root.classList.toggle("is-scrolled", window.scrollY > 16);
        raf = 0;
      });
    };
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress, { passive: true });
    updateProgress();

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) {
      return () => {
        window.removeEventListener("scroll", updateProgress);
        window.removeEventListener("resize", updateProgress);
        cancelAnimationFrame(raf);
        root.style.removeProperty("--page-progress");
        root.classList.remove("is-scrolled");
      };
    }

    const automatic = Array.from(document.querySelectorAll<HTMLElement>(
      "main > section:not(.hero), main > article, main > form, main > .container",
    )).filter((node) => !node.hasAttribute("data-reveal"));
    automatic.forEach((node) => { node.dataset.reveal = "auto"; });

    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (!nodes.length) return () => {
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
      cancelAnimationFrame(raf);
      root.style.removeProperty("--page-progress");
      root.classList.remove("is-scrolled");
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const node = entry.target as HTMLElement;
        if (entry.isIntersecting) node.dataset.revealed = "true";
        else delete node.dataset.revealed;
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });

    nodes.forEach((node) => observer.observe(node));
    root.classList.add("scroll-reveals-ready");
    return () => {
      observer.disconnect();
      root.classList.remove("scroll-reveals-ready");
      nodes.forEach((node) => delete node.dataset.revealed);
      automatic.forEach((node) => delete node.dataset.reveal);
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
      cancelAnimationFrame(raf);
      root.style.removeProperty("--page-progress");
      root.classList.remove("is-scrolled");
    };
  }, [path]);

  return null;
}
