import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

async function main() {
  const isProductionVercelBuild = process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production";
  const explicitlyRequested = process.argv.includes("--force");
  if (!isProductionVercelBuild && !explicitlyRequested) {
    console.log("Skipped admin password sync outside an explicit run or Vercel production build.");
    return;
  }

  const email = (process.env.ADMIN_EMAIL ?? process.env.SEED_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD ?? "";

  if (!email || !password) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in the production environment file first.");
  }
  if (password.length < 10 || password.length > 128 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error("The configured admin password does not meet the app's password rules.");
  }

  const user = await db.user.findUnique({
    where: { email },
    include: { roles: { include: { role: true } } },
  });
  if (!user) throw new Error(`No existing account was found for ${email}; no account was created.`);
  if (!user.roles.some(({ role }) => role.key === "admin")) {
    throw new Error(`The existing account ${email} does not have the admin role; no changes were made.`);
  }
  if (await bcrypt.compare(password, user.passwordHash)) {
    console.log(`The existing admin password for ${email} already matches the production configuration.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId: user.id } }),
    db.emailToken.deleteMany({ where: { userId: user.id, type: "reset", usedAt: null } }),
  ]);

  console.log(`Synchronized the existing admin password for ${email}. Active sessions were revoked.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Admin password sync failed.");
    process.exitCode = 1;
  })
  .finally(async () => db.$disconnect());
