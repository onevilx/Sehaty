-- Additive metadata only. Existing documents remain UPLOADED/version 0.
ALTER TABLE "documents"
  ADD COLUMN "correction_reason" TEXT,
  ADD COLUMN "review_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "reviewed_by" TEXT,
  ADD COLUMN "reviewed_at" TIMESTAMP(3);
