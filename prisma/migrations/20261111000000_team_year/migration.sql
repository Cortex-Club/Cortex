-- Team entries belong to a year (the session that starts that year). Existing entries are the 2026 team.
ALTER TABLE "LeadershipEntry" ADD COLUMN "year" INTEGER NOT NULL DEFAULT 2026;
ALTER TABLE "LeadershipEntry" ALTER COLUMN "year" DROP DEFAULT;
CREATE INDEX "LeadershipEntry_year_idx" ON "LeadershipEntry"("year");
