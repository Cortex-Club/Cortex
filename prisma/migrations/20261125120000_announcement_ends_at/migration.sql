-- How long a notice stays on the site: hidden from the notice bar and lists after this time. NULL = until removed.
ALTER TABLE "Announcement" ADD COLUMN "endsAt" TIMESTAMP(3);
