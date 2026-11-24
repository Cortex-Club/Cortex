-- Set once the member picks, uploads or removes a profile photo themselves: Google/GitHub photos are
-- only imported while this is null, so a later sign-in never overrides their choice.
ALTER TABLE "Profile" ADD COLUMN "avatarChosenAt" TIMESTAMP(3);
