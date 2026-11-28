// Runs before `next build`. A production deploy whose code expects a database column that is not there yet fails
// on every request (Nov 2026: Announcement.endsAt). So on Vercel production builds, stop the build while any
// migration is pending; the live version keeps serving until "Migrate production database" has been run.
// Local and preview builds skip this, so a local build never contacts the production database.
import { execFileSync } from "node:child_process";

if (process.env.VERCEL_ENV !== "production") process.exit(0);

let out;
try {
  out = execFileSync("npx", ["prisma", "migrate", "status"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" });
} catch (e) {
  out = `${e.stdout ?? ""}${e.stderr ?? ""}`; // exits 1 when something is pending, and on errors
}

if (/Database schema is up to date/i.test(out)) {
  console.log("[migrations] production database is up to date.");
  process.exit(0);
}
const pending = /have not yet been applied/i.test(out);
console.error(out.replace(/postgres(ql)?:\/\/[^\s"]+/g, "<database url>"));
console.error(pending
  ? "\n[migrations] This deploy needs database migrations that production does not have yet. The current version stays live.\n" +
    "  1. GitHub → Actions → \"Migrate production database\" → Run workflow on main, type: migrate production\n" +
    "  2. Vercel → Deployments → this deployment → Redeploy"
  : "\n[migrations] Could not check the production database's migrations, so the deploy was stopped to be safe. Retry the deploy; if it keeps failing, check DATABASE_URL.");
process.exit(1);
