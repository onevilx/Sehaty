-- Remove legacy identifiers that cannot satisfy the new relationship.
UPDATE "chat_sessions" AS session
SET "receptionist_id" = NULL
WHERE "receptionist_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "users"
    WHERE "users"."id" = session."receptionist_id"
  );

CREATE INDEX "chat_sessions_receptionist_id_idx"
ON "chat_sessions"("receptionist_id");

ALTER TABLE "chat_sessions"
ADD CONSTRAINT "chat_sessions_receptionist_id_fkey"
FOREIGN KEY ("receptionist_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
