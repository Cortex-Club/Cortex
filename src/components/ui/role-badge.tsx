import { SealCheck, Star, BookOpenText } from "@phosphor-icons/react/ssr";

/**
 * A title worn as an insignia rather than a word: a struck mark plus engraved small caps.
 * lead = an office (President, Division Lead…), member = Community member, learner = an account only.
 */
export function RoleBadge({ tier, children, size }: { tier: "lead" | "member" | "learner"; children: React.ReactNode; size?: "sm" }) {
  const Icon = tier === "lead" ? Star : tier === "member" ? SealCheck : BookOpenText;
  return (
    <span className={`role-badge rb-${tier}${size ? ` rb-${size}` : ""}`}>
      <span className="rb-mark" aria-hidden="true"><Icon weight={tier === "learner" ? "regular" : "fill"} /></span>
      <span className="rb-text">{children}</span>
    </span>
  );
}
