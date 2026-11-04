-- Close Supabase's auto-generated Data API (PostgREST) over the app's tables.
--
-- The app reads and writes only through Prisma as the table owner (postgres, BYPASSRLS), and never uses
-- the Data API. Supabase grants its API roles (anon, authenticated) full access to tables created in
-- `public`, so with RLS off anyone holding the public anon key could read or write every table, including
-- User, Session and EmailToken. This removes those grants, stops future tables from receiving them, and
-- enables RLS with no policies as a second barrier. The owner role is unaffected.
--
-- Guarded so it is a no-op on plain PostgreSQL (local Docker, CI), where the Supabase roles do not exist.
DO $$
DECLARE
  t record;
  api_role text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;

  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
