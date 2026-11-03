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
    const homeStaggered: HTMLElement[] = [];
    const homeAddedReveal: HTMLElement[] = [];
    if (reducedMotion || !("IntersectionObserver" in window)) {
      return () => {
        window.removeEventListener("scroll", updateProgress);
        window.removeEventListener("resize", updateProgress);
        cancelAnimationFrame(raf);
        root.style.removeProperty("--page-progress");
        root.classList.remove("is-scrolled");
      };
    }

    if (document.querySelector(".home-intro")) {
      const groups = [
        Array.from(document.querySelectorAll<HTMLElement>(".home-intro .hero-copy > *")),
        Array.from(document.querySelectorAll<HTMLElement>(".home-intro .about-grid > *, .home-intro .about-grid .principle")),
        Array.from(document.querySelectorAll<HTMLElement>("main > section .section-head > div:first-child > *, main > section .section-head > a, main > section .section-head > .row > *")),
        Array.from(document.querySelectorAll<HTMLElement>("main > section .grid > *")),
        Array.from(document.querySelectorAll<HTMLElement>("main > section .team-gallery-toolbar > *, main > section .team-gallery > *")),
        Array.from(document.querySelectorAll<HTMLElement>("#join .container > div > *")),
      ];
      const seen = new Set<HTMLElement>();
      groups.forEach((group) => group.forEach((node, index) => {
        if (seen.has(node)) return;
        seen.add(node);
        if (!node.hasAttribute("data-reveal")) {
          node.dataset.reveal = "home-stagger";
          homeAddedReveal.push(node);
        }
        node.style.setProperty("--reveal-delay", `${Math.min(index, 4) * 65}ms`);
        homeStaggered.push(node);
      }));
    }

    const automatic = Array.from(document.querySelectorAll<HTMLElement>(
      "main > section:not(.hero), main > article, main > form, main > .container",
    )).filter((node) => !node.hasAttribute("data-reveal"));
    automatic.forEach((node) => { node.dataset.reveal = "auto"; });

    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (!nodes.length) return () => {
      homeAddedReveal.forEach((node) => delete node.dataset.reveal);
      homeStaggered.forEach((node) => node.style.removeProperty("--reveal-delay"));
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
      homeAddedReveal.forEach((node) => delete node.dataset.reveal);
      homeStaggered.forEach((node) => node.style.removeProperty("--reveal-delay"));
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
      cancelAnimationFrame(raf);
      root.style.removeProperty("--page-progress");
      root.classList.remove("is-scrolled");
    };
  }, [path]);

  return null;
}
