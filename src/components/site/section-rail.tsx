"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MazeC } from "@/components/brand/logo";

const SECTIONS = [
  ["top", "Home", "Return to the CORTEX introduction"],
  ["about", "About", "Read the society mission and principles"],
  ["divisions", "Divisions", "Explore the society's technical divisions"],
  ["events", "Events", "Browse upcoming talks and workshops"],
  ["team", "Team", "Meet the leadership and community"],
  ["insights", "Insights", "Read articles and technical discussions"],
  ["research", "Research", "Explore curated papers and engineering reads"],
  ["learn", "Learning", "Open structured learning roadmaps"],
  ["problems", "Problem Lab", "Find practical challenges to solve"],
  ["join", "Join", "Create an account or apply to the community"],
  ["contact", "Contact", "Find ways to connect with CORTEX"],
] as const;

/** Compact clickable homepage wayfinding rail; the active marker follows the section in view. */
export function SectionRail() {
  const [active, setActive] = useState("top");
  const index = Math.max(0, SECTIONS.findIndex(([id]) => id === active));

  useEffect(() => {
    const nodes = SECTIONS.map(([id]) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      const current = entries.filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (current) setActive(current.target.id);
    }, { rootMargin: "-32% 0px -52% 0px", threshold: [0, .15, .35, .6] });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <aside className="hero-index" aria-label="Homepage section navigation">
      <Link className="hero-index-mark" href="#top" aria-label="Back to CORTEX home"><MazeC /></Link>
      <span className="hero-index-word">CORTEX</span>
      <nav className="hero-index-nav" aria-label="Homepage sections">
        {SECTIONS.map(([id, label, description], i) => (
          <Link key={id} href={`#${id}`} aria-label={`${label}: ${description}`} aria-current={active === id ? "location" : undefined}>
            <span className="sr-only">{pad(i + 1)} {label}</span>
            <span className="hero-index-tooltip" role="tooltip"><b>{label}</b><small>{description}</small></span>
          </Link>
        ))}
      </nav>
      <small className="hero-index-current"><b>{pad(index + 1)}</b><span>{SECTIONS[index][1]}</span></small>
    </aside>
  );
}
