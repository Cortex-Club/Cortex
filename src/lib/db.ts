import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Next.js loads .env itself; standalone scripts (seeds, tests) need it loaded here since Prisma 7 stopped doing it.
if (!process.env.DATABASE_URL) try { process.loadEnvFile(); } catch {}

const g = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const url = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/cortex");
  let max: number | undefined;
  // Vercel runs short-lived serverless functions. Supabase's session pooler (5432) has a small per-role
  // connection cap, so use transaction pooling (6543) and a small pool for runtime traffic. node-pg uses
  // unnamed prepared statements, which the transaction pooler supports.
  if (url.hostname.endsWith(".pooler.supabase.com") && url.port === "5432") {
    url.port = "6543";
    // The public pages issue a few parallel reads, so keep enough local
    // concurrency to avoid serializing every query while staying conservative.
    max = 3;
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: url.toString(), ...(max ? { max } : {}) }),
    log: process.env.PRISMA_LOG ? ["query", "warn", "error"] : ["warn", "error"],
  });
}

export const db = g.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") g.prisma = db;
