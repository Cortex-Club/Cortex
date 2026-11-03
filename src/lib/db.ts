import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };

function getDatabaseUrl() {
  const value = process.env.DATABASE_URL;
  if (!value) return undefined;

  // Vercel runs short-lived serverless functions. Supabase's session pooler
  // (5432) has a small per-role connection cap, so use transaction pooling
  // and a small Prisma-side pool for runtime traffic.
  const url = new URL(value);
  if (url.hostname.endsWith(".pooler.supabase.com") && url.port === "5432") {
    url.port = "6543";
    url.searchParams.set("pgbouncer", "true");
    url.searchParams.set("connection_limit", "1");
  }
  return url.toString();
}

const databaseUrl = getDatabaseUrl();
export const db = g.prisma ?? new PrismaClient({
  ...(databaseUrl ? { datasources: { db: { url: databaseUrl } } } : {}),
  log: process.env.PRISMA_LOG ? ["query", "warn", "error"] : ["warn", "error"],
});

if (process.env.NODE_ENV !== "production") g.prisma = db;
