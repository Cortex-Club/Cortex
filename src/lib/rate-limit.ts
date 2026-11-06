import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { HttpError } from "./auth";

type Bucket = { count: number; reset: number };
const fallbackBuckets = new Map<string, Bucket>();
let requestsSinceCleanup = 0;

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function localLimit(key: string, limit: number, windowMs: number, message: string, now: number) {
  const current = fallbackBuckets.get(key);
  if (!current || current.reset <= now) fallbackBuckets.set(key, { count: 1, reset: now + windowMs });
  else if (current.count >= limit) throw new HttpError(429, message);
  else current.count += 1;
  if (fallbackBuckets.size > 5000) {
    for (const [bucketKey, bucket] of fallbackBuckets) if (bucket.reset <= now) fallbackBuckets.delete(bucketKey);
  }
}

/**
 * Shared fixed-window limit, stored in Postgres so Vercel instances agree.
 * If the additive limiter table has not been migrated yet, retain the former
 * per-instance limit until the migration is applied, avoiding an outage.
 */
export async function rateLimit(key: string, limit: number, windowMs: number, message = "Too many requests. Please slow down and try again shortly.") {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  const bucketKey = digest(key);
  try {
    // Compare-and-swap keeps concurrent requests from losing increments.
    let applied = false;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const bucket = await db.rateLimitBucket.findUnique({ where: { key: bucketKey } });
      if (!bucket) {
        try {
          await db.rateLimitBucket.create({ data: { key: bucketKey, count: 1, resetAt } });
          applied = true;
          break;
        } catch (error) {
          if ((error as { code?: string })?.code === "P2002") continue;
          throw error;
        }
      }
      if (bucket.resetAt <= now) {
        const changed = await db.rateLimitBucket.updateMany({
          where: { key: bucketKey, resetAt: bucket.resetAt },
          data: { count: 1, resetAt },
        });
        if (changed.count) { applied = true; break; }
        continue;
      }
      if (bucket.count >= limit) throw new HttpError(429, message);
      const changed = await db.rateLimitBucket.updateMany({
        where: { key: bucketKey, count: bucket.count, resetAt: bucket.resetAt },
        data: { count: { increment: 1 } },
      });
      if (changed.count) { applied = true; break; }
    }
    if (!applied) throw new HttpError(503, "Request limit service is busy. Please try again shortly.");
    requestsSinceCleanup += 1;
    if (requestsSinceCleanup >= 250) {
      requestsSinceCleanup = 0;
      void db.rateLimitBucket.deleteMany({ where: { resetAt: { lt: now } } }).catch(() => undefined);
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    // Graceful migration/DB outage behavior matches the previous local limiter.
    // The persistent table should be enabled in production for cross-instance limits.
    localLimit(bucketKey, limit, windowMs, message, now.getTime());
  }
}

/** True when `key` has already used up `limit` in its current window. Reads only: does not count as a request. */
export async function overLimit(key: string, limit: number): Promise<boolean> {
  const bucketKey = digest(key);
  const now = new Date();
  try {
    const bucket = await db.rateLimitBucket.findUnique({ where: { key: bucketKey } });
    if (bucket) return bucket.resetAt > now && bucket.count >= limit;
  } catch { /* table not migrated / DB down: fall through to the per-instance buckets */ }
  const local = fallbackBuckets.get(bucketKey);
  return !!local && local.reset > now.getTime() && local.count >= limit;
}

/** Forget a key's window entirely (e.g. after the account owner proves themselves by resetting the password). */
export async function clearLimit(key: string) {
  const bucketKey = digest(key);
  fallbackBuckets.delete(bucketKey);
  await db.rateLimitBucket.deleteMany({ where: { key: bucketKey } }).catch(() => undefined);
}

/** Blocks the same user posting identical text twice within the window. */
const recent = new Map<string, number>();
export function rejectDuplicate(userId: string, scope: string, text: string, windowMs = 60_000) {
  const key = `${userId}:${scope}:${text.trim().toLowerCase().slice(0, 500)}`;
  const now = Date.now();
  const last = recent.get(key);
  if (last && now - last < windowMs) throw new HttpError(409, "That looks like a duplicate of what you just posted.");
  recent.set(key, now);
  if (recent.size > 5000) for (const [recentKey, time] of recent) if (now - time > windowMs) recent.delete(recentKey);
}
