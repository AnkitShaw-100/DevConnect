-- Milestone 8: interest onboarding. Add a scalar list of Tag slugs to User.
-- Non-destructive: the column defaults to an empty array for existing rows.
ALTER TABLE "User" ADD COLUMN "interests" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
