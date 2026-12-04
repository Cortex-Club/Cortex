-- Restore the Problem Lab tables and Team."problemId" after they were removed from the production database by hand
-- (Dec 2026). The schema and code still use them, so /dashboard, /teams and the welcome step failed with P2021/P2022.
-- Every statement is guarded, so this is a no-op wherever the objects still exist (local Docker, CI). Rows that were
-- deleted are not recovered; only the structure comes back, matching migrations init, index_foreign_keys and
-- search_indexes.

CREATE TABLE IF NOT EXISTS "Problem" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "whyMatters" TEXT,
    "expectedOutcome" TEXT,
    "concepts" TEXT NOT NULL DEFAULT '[]',
    "skills" TEXT NOT NULL DEFAULT '[]',
    "difficulty" TEXT NOT NULL,
    "resources" TEXT,
    "deadline" TIMESTAMP(3),
    "direction" TEXT,
    "approval" TEXT NOT NULL DEFAULT 'pending',
    "stage" TEXT NOT NULL DEFAULT 'open',
    "reviewNote" TEXT,
    "suggestedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Problem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ProblemInterest" (
    "problemId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProblemInterest_pkey" PRIMARY KEY ("problemId","userId")
);

CREATE TABLE IF NOT EXISTS "ProblemSave" (
    "problemId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProblemSave_pkey" PRIMARY KEY ("problemId","userId")
);

CREATE TABLE IF NOT EXISTS "ProblemSubmission" (
    "id" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "teamId" TEXT,
    "repoUrl" TEXT NOT NULL,
    "demoUrl" TEXT,
    "summary" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "reviewNote" TEXT,
    "reviewerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProblemSubmission_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Team" ADD COLUMN IF NOT EXISTS "problemId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Problem_slug_key" ON "Problem"("slug");
CREATE INDEX IF NOT EXISTS "Problem_suggestedById_idx" ON "Problem"("suggestedById");
CREATE INDEX IF NOT EXISTS "ProblemInterest_userId_idx" ON "ProblemInterest"("userId");
CREATE INDEX IF NOT EXISTS "ProblemSave_userId_idx" ON "ProblemSave"("userId");
CREATE INDEX IF NOT EXISTS "ProblemSubmission_problemId_idx" ON "ProblemSubmission"("problemId");
CREATE INDEX IF NOT EXISTS "ProblemSubmission_teamId_idx" ON "ProblemSubmission"("teamId");
CREATE INDEX IF NOT EXISTS "ProblemSubmission_userId_idx" ON "ProblemSubmission"("userId");
CREATE INDEX IF NOT EXISTS "Team_problemId_idx" ON "Team"("problemId");
CREATE INDEX IF NOT EXISTS "Problem_title_idx" ON "Problem" USING GIN ("title" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Problem_description_idx" ON "Problem" USING GIN ("description" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Problem_concepts_idx" ON "Problem" USING GIN ("concepts" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Problem_skills_idx" ON "Problem" USING GIN ("skills" gin_trgm_ops);

DO $$
DECLARE
  fk record;
  t text;
  api_role text;
BEGIN
  FOR fk IN SELECT * FROM (VALUES
    ('Problem', 'Problem_suggestedById_fkey', 'FOREIGN KEY ("suggestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE'),
    ('ProblemInterest', 'ProblemInterest_problemId_fkey', 'FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
    ('ProblemInterest', 'ProblemInterest_userId_fkey', 'FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
    ('ProblemSave', 'ProblemSave_problemId_fkey', 'FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
    ('ProblemSave', 'ProblemSave_userId_fkey', 'FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
    ('ProblemSubmission', 'ProblemSubmission_problemId_fkey', 'FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE CASCADE ON UPDATE CASCADE'),
    ('ProblemSubmission', 'ProblemSubmission_userId_fkey', 'FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE'),
    ('ProblemSubmission', 'ProblemSubmission_teamId_fkey', 'FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE'),
    ('Team', 'Team_problemId_fkey', 'FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE SET NULL ON UPDATE CASCADE')
  ) AS v(tbl, name, def) LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = fk.name) THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I %s', fk.tbl, fk.name, fk.def);
    END IF;
  END LOOP;

  -- Same lockdown as 20261105000000_lock_down_data_api, for the recreated tables.
  FOREACH t IN ARRAY ARRAY['Problem', 'ProblemInterest', 'ProblemSave', 'ProblemSubmission'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', t, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
