import { PrismaClient } from "@prisma/client";
import { DEFAULT_JOIN } from "../src/lib/constants";

const db = new PrismaClient();

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("API test preparation requires an explicit isolated DATABASE_URL.");
  if (!url.startsWith("file:")) {
    let hostname = "";
    try { hostname = new URL(url).hostname; } catch { throw new Error("API test DATABASE_URL is invalid."); }
    if (!new Set(["localhost", "127.0.0.1", "::1"]).has(hostname)) {
      throw new Error("API test preparation refuses to change a non-local database.");
    }
  }
  await db.siteSetting.upsert({
    where: { key: "join" },
    update: { value: JSON.stringify({ ...DEFAULT_JOIN, applicationsOpen: true }) },
    create: { key: "join", value: JSON.stringify({ ...DEFAULT_JOIN, applicationsOpen: true }) },
  });
}

main().finally(() => db.$disconnect());
