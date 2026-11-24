import Link from "next/link";

export default function NotFound() {
  return <section className="not-found container" aria-labelledby="not-found-title">
    <span className="eyebrow">404 · Signal not found</span>
    <h1 id="not-found-title">This page isn’t here.</h1>
    <p className="muted">The link may be outdated, or the page may have moved. Return to CORTEX and continue exploring.</p>
    <div className="row"><Link href="/" className="btn primary">Back to CORTEX</Link><Link href="/events" className="btn">Browse events</Link></div>
  </section>;
}
