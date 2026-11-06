-- Two-factor login (TOTP). All additive: existing accounts keep signing in exactly as before until they opt in.
ALTER TABLE "User" ADD COLUMN "totpSecret" TEXT,
ADD COLUMN "totpEnabledAt" TIMESTAMP(3),
ADD COLUMN "totpLastStep" INTEGER,
ADD COLUMN "recoveryCodes" TEXT NOT NULL DEFAULT '[]';
