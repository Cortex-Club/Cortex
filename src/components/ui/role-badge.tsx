import { Crown, Medal, SealCheck, Star, BookOpenText } from "@phosphor-icons/react/ssr";

export type MetalFinish = "gold" | "platinum" | "titanium";

const GOLD_TITLES = new Set(["president", "faculty coordinator"]);
const PLATINUM_TITLES = new Set(["vice president", "junior president", "junior vice president", "chief coordinator", "treasurer"]);

/** Maps executive/lead titles to brushed metal finishes (gold -> platinum -> titanium). */
export function getMetalFinish(title: string): MetalFinish {
  const key = title.trim().toLowerCase();
  if (GOLD_TITLES.has(key)) return "gold";
  if (PLATINUM_TITLES.has(key)) return "platinum";
  return "titanium";
}

/**
 * A title worn as an insignia rather than a word:
 * - lead = brushed metal finish (gold for top posts, platinum for senior officers, titanium for leads);
 * - member = Community member (quiet dot);
 * - learner = an account only.
 */
export function RoleBadge({ tier, children, size, metal }: {
  tier: "lead" | "member" | "learner";
  children: React.ReactNode;
  size?: "sm";
  metal?: MetalFinish;
}) {
  const finish = tier === "lead" ? (metal ?? getMetalFinish(typeof children === "string" ? children : "")) : null;
  const Icon = finish === "gold" ? Crown : finish === "platinum" ? Medal : tier === "lead" ? Star : tier === "member" ? SealCheck : BookOpenText;
  return (
    <span className={`role-badge rb-${tier}${finish ? ` rb-metal-${finish}` : ""}${size ? ` rb-${size}` : ""}`}>
      <span className="rb-mark" aria-hidden="true"><Icon weight={tier === "learner" ? "regular" : "fill"} /></span>
      <span className="rb-text">{children}</span>
    </span>
  );
}

/** Red Instagram-style verified checkmark seal for approved CORTEX Community members. */
export function VerifiedTick({ size = 18, label = "Verified Community member" }: { size?: number; label?: string }) {
  return (
    <span className="verified-tick" title={label} aria-label={label}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 1.5l2.38 1.65 2.84-.34 1.24 2.58 2.66 1.07-.17 2.86 1.79 2.27-1.65 2.38.34 2.84-2.58 1.24-1.07 2.66-2.86-.17-2.27 1.79-2.38-1.65-2.84.34-1.24-2.58-2.66-1.07.17-2.86L1.26 12l1.65-2.38-.34-2.84 2.58-1.24 1.07-2.66 2.86.17L12 1.5z"
          fill="currentColor"
        />
        <path
          d="M8.9 12.3l2.1 2.1 4.3-4.6"
          stroke="#fff"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
