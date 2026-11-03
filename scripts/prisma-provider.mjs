// Keeps one Prisma schema working on both databases the project supports.
//
// Local development uses SQLite (DATABASE_URL="file:./dev.db"); production uses PostgreSQL. Prisma needs the
// `provider` in the datasource block to match the database, so this script sets it from DATABASE_URL before
// `prisma generate` / `prisma db push` run. It only edits the `provider` line of the `datasource` block.
//
//   file:...            -> sqlite
//   postgres(ql)://...  -> postgresql
//   unset               -> left unchanged (and a hard error on Vercel, where a missing database is a mistake)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const schemaPath = fileURLToPath(new URL("../prisma/schema.prisma", import.meta.url));
const url = process.env.DATABASE_URL?.trim();

if (!url) {
  if (process.env.VERCEL) {
    console.error("[prisma-provider] DATABASE_URL is not set for this Vercel environment. Add it under Project Settings > Environment Variables (Production and Preview) and redeploy.");
    process.exit(1);
  }
  console.log("[prisma-provider] DATABASE_URL not set; leaving the schema provider unchanged.");
  process.exit(0);
}

const wanted = /^postgres(ql)?:\/\//i.test(url) ? "postgresql" : /^file:/i.test(url) ? "sqlite" : null;
if (!wanted) {
  console.error("[prisma-provider] DATABASE_URL must start with postgresql://, postgres:// or file:");
  process.exit(1);
}

const schema = readFileSync(schemaPath, "utf8");
const block = /datasource\s+db\s*\{[^}]*\}/.exec(schema);
if (!block) {
  console.error("[prisma-provider] Could not find the `datasource db` block in prisma/schema.prisma.");
  process.exit(1);
}
const updated = block[0].replace(/(provider\s*=\s*)"[^"]*"/, `$1"${wanted}"`);
if (updated === block[0]) {
  console.log(`[prisma-provider] provider already "${wanted}".`);
} else {
  writeFileSync(schemaPath, schema.replace(block[0], updated));
  console.log(`[prisma-provider] provider set to "${wanted}".`);
}
