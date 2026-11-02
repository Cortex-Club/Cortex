import { PrismaClient } from "@prisma/client";
import { DEFAULT_ROLES, PERMISSIONS } from "../src/lib/permissions";

const db = new PrismaClient();

async function main() {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await db.permission.upsert({ where: { key }, update: { description }, create: { key, description } });
  }
  const permissions = new Map((await db.permission.findMany()).map((p) => [p.key, p.id]));
  for (const roleData of DEFAULT_ROLES) {
    const role = await db.role.upsert({
      where: { key: roleData.key },
      update: { name: roleData.name, description: roleData.description, isSystem: true },
      create: { key: roleData.key, name: roleData.name, description: roleData.description, isSystem: true },
    });
    await db.rolePermission.deleteMany({ where: { roleId: role.id } });
    await db.rolePermission.createMany({ data: roleData.permissions.map((key) => ({ roleId: role.id, permissionId: permissions.get(key)! })) });
  }
  console.log(`Updated ${DEFAULT_ROLES.length} system roles and ${Object.keys(PERMISSIONS).length} permissions.`);
}

main().finally(() => db.$disconnect());
