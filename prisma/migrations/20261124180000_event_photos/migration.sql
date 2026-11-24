-- Event memories: photos from a past event, as a JSON list of uploaded /media/ images (like agenda).
ALTER TABLE "Event" ADD COLUMN "photos" TEXT NOT NULL DEFAULT '[]';
