"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Fades and lifts its content in when it scrolls into view. Static under reduced motion. */
export function Reveal({ children, delay = 0, y = 28, className, as = "div" }: { children: ReactNode; delay?: number; y?: number; className?: string; as?: "div" | "li" | "article" | "section" }) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.9, delay, ease: EASE }}
    >
      {children}
    </Tag>
  );
}

/** Splits a heading into words that rise out of a mask, one after another. */
export function SplitTitle({ text, as = "h2", className, id, delay = 0 }: { text: string; as?: "h1" | "h2" | "h3"; className?: string; id?: string; delay?: number }) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <Tag id={id} className={className} aria-label={text} initial="hidden" whileInView="shown" viewport={{ once: true, amount: 0.4 }}>
      {words.map((w, i) => (
        <span key={i} aria-hidden="true" className="inline-block overflow-hidden pb-[0.12em] -mb-[0.12em] align-bottom">
          <motion.span
            className="inline-block"
            variants={{ hidden: reduce ? {} : { y: "105%" }, shown: { y: 0 } }}
            transition={{ duration: 1, delay: delay + i * 0.06, ease: EASE }}
          >
            {w}
          </motion.span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </Tag>
  );
}
