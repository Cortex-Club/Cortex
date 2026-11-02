type SkeletonPageProps = { variant?: "standard" | "dashboard"; cards?: number };

/** Shared route fallback that preserves the page's shape while real content loads. */
export function SkeletonPage({ variant = "standard", cards = 3 }: SkeletonPageProps) {
  return (
    <section className={`container skeleton-page skeleton-${variant}`} aria-busy="true" aria-label="Loading page">
      <p className="sr-only" role="status">Loading page content…</p>
      <div className="skeleton-line skeleton-eyebrow" />
      <div className="skeleton-line skeleton-heading" />
      <div className="skeleton-line skeleton-intro" />
      <div className="skeleton-grid">
        {Array.from({ length: cards }, (_, index) => (
          <article className="skeleton-card" key={index}>
            <div className="skeleton-line skeleton-card-label" />
            <div className="skeleton-line skeleton-card-title" />
            <div className="skeleton-line" />
            <div className="skeleton-line skeleton-short" />
          </article>
        ))}
      </div>
    </section>
  );
}
