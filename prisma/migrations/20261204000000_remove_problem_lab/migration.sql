DELETE FROM "AuditLog"
WHERE "targetType" IN ('problem', 'submission')
   OR "action" IN ('problem.approve', 'problem.reject', 'problem.stage', 'submission.review');

DELETE FROM "RolePermission"
WHERE "permissionId" IN (
  SELECT "id" FROM "Permission"
  WHERE "key" IN ('problem.suggest', 'problem.participate', 'problem.approve')
);

DELETE FROM "Permission"
WHERE "key" IN ('problem.suggest', 'problem.participate', 'problem.approve');

ALTER TABLE "Team" DROP COLUMN IF EXISTS "problemId";

DROP TABLE IF EXISTS "ProblemInterest";
DROP TABLE IF EXISTS "ProblemSave";
DROP TABLE IF EXISTS "ProblemSubmission";
DROP TABLE IF EXISTS "Problem";
