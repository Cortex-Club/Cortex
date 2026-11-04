import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env. Load it for local CLI runs; real env vars (CI, Vercel, --env-file) win.
try { process.loadEnvFile(); } catch {}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // `prisma generate` needs no database, so a missing URL must not fail the build.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
