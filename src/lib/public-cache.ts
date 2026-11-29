import { revalidateTag, unstable_cache } from "next/cache";

/**
 * Shared cache for public, viewer-independent page data, so a freshly started function can render the homepage and
 * site chrome without opening database connections first (the cold-start cost). Stored in Next's data cache, which
 * on Vercel is shared by every instance and survives deployments.
 *
 * Freshness: any successful write through the API clears it (see src/server/app.ts), and entries also expire after
 * REVALIDATE seconds, covering changes that do not go through the API (cron, scripts, time passing, e.g. an event
 * moving from upcoming to past).
 *
 * unstable_cache stores JSON, which would turn Dates into strings; values are packed with Dates tagged and revived.
 */
export const PUBLIC_TAG = "public";
const REVALIDATE = 300;

const pack = (v: unknown) =>
  JSON.stringify(v, function (this: Record<string, unknown>, k, val) {
    const raw = this[k];
    return raw instanceof Date ? { $date: raw.toISOString() } : val;
  });
const unpack = <T>(s: string): T =>
  JSON.parse(s, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1 && typeof v.$date === "string" ? new Date(v.$date) : v));

/** Cached version of `fn`. Arguments are part of the cache key, so they must be JSON-serialisable. */
export function publicCache<A extends unknown[], R>(fn: (...args: A) => Promise<R>, key: string) {
  const cached = unstable_cache(async (...args: A) => pack(await fn(...args)), ["public-v1", key], { tags: [PUBLIC_TAG], revalidate: REVALIDATE });
  return async (...args: A): Promise<R> => unpack<R>(await cached(...args));
}

/** Drop every public cache entry; the next request rebuilds from the database. */
export function clearPublicCache() {
  revalidateTag(PUBLIC_TAG, { expire: 0 });
}

export { pack as _pack, unpack as _unpack }; // for the self-check in tests
