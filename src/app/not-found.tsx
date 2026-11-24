import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";

const PLACES = [
  { href: "/events", label: "Events", note: "Talks, workshops and sessions" },
  { href: "/insights", label: "Insights", note: "Writing from members" },
  { href: "/learn", label: "Learning Hub", note: "Structured roadmaps" },
  { href: "/problems", label: "Problem Lab", note: "Challenges worth solving" },
];

export default function NotFound() {
  return <section className="not-found container" aria-labelledby="not-found-title">
    <span className="nf-code" aria-hidden="true">404</span>
    <span className="eyebrow">Signal not found</span>
    <h1 id="not-found-title">This page isn’t here.</h1>
    <p className="muted">The link may be outdated, or the page may have moved. Pick up from one of these instead.</p>
    <div className="row"><Link href="/" className="btn primary">Back to CORTEX <ArrowRight className="btn-arrow" size={16} /></Link><Link href="/events" className="btn">Browse events</Link></div>
    <nav className="nf-places" aria-label="Popular pages">
      {PLACES.map((p) => (
        <Link key={p.href} href={p.href}><b>{p.label}</b><span>{p.note}</span><ArrowUpRight size={16} aria-hidden="true" /></Link>
      ))}
    </nav>
  </section>;
}
