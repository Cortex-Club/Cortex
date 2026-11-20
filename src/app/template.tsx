import { ViewTransition } from "react";

/**
 * A soft fade between sections. The root template remounts when the first URL segment changes (Events → Insights),
 * so the old page fades out and the new one fades in; moving inside Dashboard or Admin keeps the same key, so the
 * sidebar never fades. Without browser support pages simply swap, as before.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <ViewTransition enter="page-in" exit="page-out" default="none">{children}</ViewTransition>;
}
