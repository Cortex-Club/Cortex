import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_ROLES, PERMISSIONS } from "../src/lib/permissions";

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

  let user = await db.user.findUnique({
    where: { email },
    include: { roles: { include: { role: true } } },
  });
  if (user && !user.roles.some(({ role }) => role.key === "admin")) {
    throw new Error(`The existing account ${email} does not have the admin role; no changes were made.`);
  }

  // Ensure the standard learner/member/admin roles exist and that the admin role
  // has the permissions defined by the application before assigning it.
  const roleKeys = ["user", "member", "admin"];
  const roleDefinitions = DEFAULT_ROLES.filter(({ key }) => roleKeys.includes(key));
  const permissionKeys = [...new Set(roleDefinitions.flatMap(({ permissions }) => permissions))];
  for (const key of permissionKeys) {
    await db.permission.upsert({
      where: { key },
      update: { description: PERMISSIONS[key as keyof typeof PERMISSIONS] },
      create: { key, description: PERMISSIONS[key as keyof typeof PERMISSIONS] },
    });
  }

  const permissionIds = new Map((await db.permission.findMany({ where: { key: { in: permissionKeys } } })).map((item) => [item.key, item.id]));
  const roles = new Map<string, { id: string }>();
  for (const definition of roleDefinitions) {
    const role = await db.role.upsert({
      where: { key: definition.key },
      update: { name: definition.name, description: definition.description, isSystem: true },
      create: { key: definition.key, name: definition.name, description: definition.description, isSystem: true },
    });
    roles.set(definition.key, role);
    await db.rolePermission.createMany({
      data: definition.permissions.map((key) => ({ roleId: role.id, permissionId: permissionIds.get(key)! })),
      skipDuplicates: true,
    });
  }

  const currentPasswordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !currentPasswordMatches) {
    const passwordHash = await bcrypt.hash(password, 12);
    if (user) {
      await db.$transaction([
        db.user.update({ where: { id: user.id }, data: { passwordHash } }),
        db.session.deleteMany({ where: { userId: user.id } }),
        db.emailToken.deleteMany({ where: { userId: user.id, type: "reset", usedAt: null } }),
      ]);
    } else {
      const baseSlug = "cortex-admin";
      const slugTaken = await db.profile.findUnique({ where: { slug: baseSlug }, select: { id: true } });
      const createdUser = await db.user.create({
        data: {
          email,
          passwordHash,
          emailVerifiedAt: new Date(),
          membershipStatus: "approved",
          profile: { create: { slug: slugTaken ? `${baseSlug}-${Date.now()}` : baseSlug, displayName: "CORTEX Admin", bio: "Platform administrator." } },
        },
      });
      await db.userRole.createMany({ data: roleKeys.map((key) => ({ userId: createdUser.id, roleId: roles.get(key)!.id })) });
      user = await db.user.findUniqueOrThrow({ where: { id: createdUser.id }, include: { roles: { include: { role: true } } } });
    }
  }

  if (user && user.roles.length && !user.roles.some(({ role }) => role.key === "admin")) {
    throw new Error(`The account ${email} is missing the admin role after synchronization.`);
  }

  console.log(`${user.roles.some(({ role }) => role.key === "admin") ? "Synchronized" : "Created"} the production admin account for ${email}.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Admin password sync failed.");
    process.exitCode = 1;
  })
  .finally(async () => db.$disconnect());
