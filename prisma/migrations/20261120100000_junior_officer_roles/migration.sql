-- Junior President and Junior Vice President: assignable roles that start with Community member permissions.
-- They are editable (not system roles), so admins can widen or narrow them in Admin → Settings → Roles.
-- Data only: no schema change. On a fresh database the permissions are seeded after migrations, so prisma/seed.ts
-- creates these roles there instead (it skips roles that already exist).
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem") VALUES
  ('role_junior_president', 'junior_president', 'Junior President', 'Society junior president', false),
  ('role_junior_vice_president', 'junior_vice_president', 'Junior Vice President', 'Society junior vice president', false)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" IN ('profile.edit_own', 'discussion.participate', 'report.create', 'library.save', 'blog.create',
                                   'problem.suggest', 'problem.participate', 'team.create', 'team.collaborate', 'member.contact_view')
WHERE r."key" IN ('junior_president', 'junior_vice_president')
  AND NOT EXISTS (SELECT 1 FROM "RolePermission" rp WHERE rp."roleId" = r."id")
ON CONFLICT DO NOTHING;
