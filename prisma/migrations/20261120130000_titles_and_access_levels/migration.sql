-- Titles and access levels become separate. A title (President, Junior President, Treasurer...) is what someone is
-- called and shows on their profile; it carries no permissions. An access level (Administrator, Event registrations,
-- division lead, admin-made levels) is what they can do. Nobody loses access: holders of the old officer roles get
-- the access level those roles used to carry.
ALTER TABLE "Role" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'access';

-- What Treasurer used to grant, as its own access level.
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind")
VALUES ('role_event_registrations', 'event_registrations', 'Event registrations', 'View attendee records and manage registration status', true, 'access')
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id" FROM "Role" r JOIN "Permission" p ON p."key" IN ('event.registrations.view', 'event.registrations.manage')
WHERE r."key" = 'event_registrations'
ON CONFLICT DO NOTHING;

-- Lead: a title held for one division ("Lead · ML"). Division powers stay with the Team Lead access level.
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind")
VALUES ('role_lead', 'lead', 'Lead', 'Leads one division (title only; Team Lead access is given separately)', true, 'title')
ON CONFLICT ("key") DO NOTHING;

-- President, Vice President and Faculty Coordinator were full administrators: keep that as the Administrator level.
INSERT INTO "UserRole" ("id", "userId", "roleId", "assignedById", "createdAt")
SELECT DISTINCT ON (ur."userId") 'ur_' || md5(random()::text || ur."userId"), ur."userId", a."id", ur."assignedById", now()
FROM "UserRole" ur JOIN "Role" r ON r."id" = ur."roleId" CROSS JOIN "Role" a
WHERE r."key" IN ('president', 'vice_president', 'faculty_coordinator') AND a."key" = 'admin'
  AND NOT EXISTS (SELECT 1 FROM "UserRole" x WHERE x."userId" = ur."userId" AND x."roleId" = a."id");

-- Treasurers keep seeing and managing event registrations.
INSERT INTO "UserRole" ("id", "userId", "roleId", "assignedById", "createdAt")
SELECT DISTINCT ON (ur."userId") 'ur_' || md5(random()::text || ur."userId"), ur."userId", e."id", ur."assignedById", now()
FROM "UserRole" ur JOIN "Role" r ON r."id" = ur."roleId" CROSS JOIN "Role" e
WHERE r."key" = 'treasurer' AND e."key" = 'event_registrations'
  AND NOT EXISTS (SELECT 1 FROM "UserRole" x WHERE x."userId" = ur."userId" AND x."roleId" = e."id");

-- The officer roles become titles: built in, no permissions.
UPDATE "Role" SET "kind" = 'title', "isSystem" = true
WHERE "key" IN ('president', 'vice_president', 'faculty_coordinator', 'treasurer', 'junior_president', 'junior_vice_president');
DELETE FROM "RolePermission" WHERE "roleId" IN (SELECT "id" FROM "Role" WHERE "kind" = 'title');
