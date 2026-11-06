-- Trigram indexes let Postgres use an index for the case-insensitive `contains` (ILIKE '%q%') searches instead of
-- scanning whole tables. Each search ORs several columns, so every column in the OR needs its own index.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX "Post_title_idx" ON "Post" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "Post_excerpt_idx" ON "Post" USING GIN ("excerpt" gin_trgm_ops);
CREATE INDEX "Post_content_idx" ON "Post" USING GIN ("content" gin_trgm_ops);

CREATE INDEX "Problem_title_idx" ON "Problem" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "Problem_description_idx" ON "Problem" USING GIN ("description" gin_trgm_ops);
CREATE INDEX "Problem_concepts_idx" ON "Problem" USING GIN ("concepts" gin_trgm_ops);
CREATE INDEX "Problem_skills_idx" ON "Problem" USING GIN ("skills" gin_trgm_ops);

CREATE INDEX "Resource_title_idx" ON "Resource" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "Resource_summary_idx" ON "Resource" USING GIN ("summary" gin_trgm_ops);
CREATE INDEX "Resource_publisher_idx" ON "Resource" USING GIN ("publisher" gin_trgm_ops);
CREATE INDEX "Resource_tags_idx" ON "Resource" USING GIN ("tags" gin_trgm_ops);
CREATE INDEX "Resource_status_createdAt_idx" ON "Resource"("status", "createdAt");

CREATE INDEX "Profile_displayName_idx" ON "Profile" USING GIN ("displayName" gin_trgm_ops);
CREATE INDEX "Profile_skills_idx" ON "Profile" USING GIN ("skills" gin_trgm_ops);
CREATE INDEX "Profile_interests_idx" ON "Profile" USING GIN ("interests" gin_trgm_ops);
