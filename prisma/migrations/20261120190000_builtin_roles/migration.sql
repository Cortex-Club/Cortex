-- Production only ever got some built-in roles (Learner, Member and Administrator from admin:sync, the Junior titles
-- and Event registrations from migrations): President, Vice President, Faculty Coordinator, Treasurer and the
-- Community roles were seeded locally but never created there. Create any that are missing, with their starting
-- permissions. Existing roles and their permissions are left exactly as they are.
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_user', 'user', 'Learner', 'Registered learner who can read, discuss and track learning', true, 'access') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_member', 'member', 'Community member', 'Official CORTEX community member', true, 'access') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_division_lead', 'division_lead', 'Division lead', 'Leads one division', true, 'access') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_cortex_team_lead', 'cortex_team_lead', 'Community member — Team Lead', 'Official member who leads one division and its learning activity', true, 'access') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_associate', 'associate', 'Community member — Associate', 'Official associate in the CORTEX community', true, 'access') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_event_registrations', 'event_registrations', 'Event registrations', 'View attendee records and manage registration status', true, 'access') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_admin', 'admin', 'Administrator', 'Full platform control', true, 'access') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_president', 'president', 'President', 'Society president', true, 'title') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_vice_president', 'vice_president', 'Vice President', 'Society vice president', true, 'title') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_junior_president', 'junior_president', 'Junior President', 'Society junior president', true, 'title') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_junior_vice_president', 'junior_vice_president', 'Junior Vice President', 'Society junior vice president', true, 'title') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_faculty_coordinator', 'faculty_coordinator', 'Faculty Coordinator', 'Faculty coordinator', true, 'title') ON CONFLICT ("key") DO NOTHING;
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind") VALUES ('role_treasurer', 'treasurer', 'Treasurer', 'Society treasurer', true, 'title') ON CONFLICT ("key") DO NOTHING;

-- Starting permissions, only for access levels that have none yet (a title never has any).
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r JOIN "Permission" p ON p."key" IN ('profile.edit_own', 'discussion.participate', 'report.create', 'library.save')
WHERE r."key" = 'user' AND NOT EXISTS (SELECT 1 FROM "RolePermission" x WHERE x."roleId" = r."id")
ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r JOIN "Permission" p ON p."key" IN ('profile.edit_own', 'discussion.participate', 'report.create', 'library.save', 'blog.create', 'problem.suggest', 'problem.participate', 'team.create', 'team.collaborate', 'member.contact_view')
WHERE r."key" = 'member' AND NOT EXISTS (SELECT 1 FROM "RolePermission" x WHERE x."roleId" = r."id")
ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r JOIN "Permission" p ON p."key" IN ('profile.edit_own', 'discussion.participate', 'report.create', 'library.save', 'blog.create', 'problem.suggest', 'problem.participate', 'team.create', 'team.collaborate', 'member.contact_view', 'roadmap.manage_division')
WHERE r."key" = 'division_lead' AND NOT EXISTS (SELECT 1 FROM "RolePermission" x WHERE x."roleId" = r."id")
ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r JOIN "Permission" p ON p."key" IN ('profile.edit_own', 'discussion.participate', 'report.create', 'library.save', 'blog.create', 'problem.suggest', 'problem.participate', 'team.create', 'team.collaborate', 'member.contact_view', 'roadmap.manage_division')
WHERE r."key" = 'cortex_team_lead' AND NOT EXISTS (SELECT 1 FROM "RolePermission" x WHERE x."roleId" = r."id")
ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r JOIN "Permission" p ON p."key" IN ('profile.edit_own', 'discussion.participate', 'report.create', 'library.save', 'blog.create', 'problem.suggest', 'problem.participate', 'team.create', 'team.collaborate', 'member.contact_view')
WHERE r."key" = 'associate' AND NOT EXISTS (SELECT 1 FROM "RolePermission" x WHERE x."roleId" = r."id")
ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r JOIN "Permission" p ON p."key" IN ('event.registrations.view', 'event.registrations.manage')
WHERE r."key" = 'event_registrations' AND NOT EXISTS (SELECT 1 FROM "RolePermission" x WHERE x."roleId" = r."id")
ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r JOIN "Permission" p ON p."key" IN ('profile.edit_own', 'discussion.participate', 'report.create', 'library.save', 'blog.create', 'problem.suggest', 'problem.participate', 'team.create', 'team.collaborate', 'member.contact_view', 'roadmap.manage_division', 'user.manage', 'role.assign', 'membership.review', 'blog.moderate', 'discussion.moderate', 'taxonomy.manage', 'resource.curate', 'roadmap.manage', 'problem.approve', 'team.moderate', 'site.manage', 'audit.view', 'settings.manage', 'event.manage', 'event.registrations.view', 'event.registrations.manage')
WHERE r."key" = 'admin' AND NOT EXISTS (SELECT 1 FROM "RolePermission" x WHERE x."roleId" = r."id")
ON CONFLICT DO NOTHING;

UPDATE "Role" SET "kind" = 'title', "isSystem" = true WHERE "key" IN ('president', 'vice_president', 'junior_president', 'junior_vice_president', 'faculty_coordinator', 'treasurer');
