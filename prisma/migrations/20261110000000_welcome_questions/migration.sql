-- Welcome step: admin-managed questions asked once after sign-up, and a marker for who has finished it.
ALTER TABLE "ApplicationField" ADD COLUMN "form" TEXT NOT NULL DEFAULT 'join';
ALTER TABLE "Profile" ADD COLUMN "onboardingAnswers" TEXT NOT NULL DEFAULT '{}',
ADD COLUMN "onboardedAt" TIMESTAMP(3);

-- Everyone who already has an account has effectively onboarded: they never see the welcome step.
UPDATE "Profile" SET "onboardedAt" = CURRENT_TIMESTAMP WHERE "onboardedAt" IS NULL;

INSERT INTO "ApplicationField" ("id", "key", "label", "help", "type", "options", "required", "active", "sortOrder", "form")
VALUES ('welcome_heard_from', 'heard_from', 'How did you hear about CORTEX?', NULL, 'select',
        '["Instagram","A friend","College event","Website","Other"]', false, true, 0, 'welcome')
ON CONFLICT ("key") DO NOTHING;
