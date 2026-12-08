-- Pending deletion is excluded from Submit while object storage is outside SQL.
ALTER TABLE "documents" ADD COLUMN "deleting" BOOLEAN NOT NULL DEFAULT false;
