-- Lead: a title held for one division ("Lead · ML"). Division powers stay with the Team Lead access level.
INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "kind")
VALUES ('role_lead', 'lead', 'Lead', 'Leads one division (title only; Team Lead access is given separately)', true, 'title')
ON CONFLICT ("key") DO NOTHING;
