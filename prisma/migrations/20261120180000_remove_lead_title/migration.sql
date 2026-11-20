-- Undo the Lead title (20261120170000_lead_title, already applied in production). Anyone holding it loses only the
-- title tag; it never carried permissions.
DELETE FROM "Role" WHERE "key" = 'lead' AND "kind" = 'title';
