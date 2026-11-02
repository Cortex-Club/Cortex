import { HttpError } from "./auth";

// Simple fixed-window limiter held in process memory. Good for a single instance; swap the Map for Redis
// (same interface) when running several instances.
type Bucket = { count: number; reset: number };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number, message = "Too many requests. Please slow down and try again shortly.") {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
  } else if (++b.count > limit) {
    throw new HttpError(429, message);
  }
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
}

/** Blocks the same user posting identical text twice within the window. */
const recent = new Map<string, number>();
export function rejectDuplicate(userId: string, scope: string, text: string, windowMs = 60_000) {
  const key = `${userId}:${scope}:${text.trim().toLowerCase().slice(0, 500)}`;
  const now = Date.now();
  const last = recent.get(key);
  if (last && now - last < windowMs) throw new HttpError(409, "That looks like a duplicate of what you just posted.");
  recent.set(key, now);
  if (recent.size > 5000) for (const [k, v] of recent) if (now - v > windowMs) recent.delete(k);
}
