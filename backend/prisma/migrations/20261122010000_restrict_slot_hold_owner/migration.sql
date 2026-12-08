-- One atomic statement: refuse inconsistent legacy references without altering data.
-- Do not use an outer BEGIN: Prisma must be able to record a preflight failure.
DO $$
DECLARE orphan_count BIGINT;
BEGIN
  LOCK TABLE "users", "slots" IN SHARE ROW EXCLUSIVE MODE;

  SELECT COUNT(*) INTO orphan_count
  FROM "slots" s
  LEFT JOIN "users" u ON u."id" = s."held_by_user_id"
  WHERE s."held_by_user_id" IS NOT NULL AND u."id" IS NULL;

  IF orphan_count > 0 THEN
    RAISE EXCEPTION 'Slot hold owner migration blocked: % orphan user reference(s)', orphan_count
      USING HINT = 'Inspect slots LEFT JOIN users on held_by_user_id. Reconcile each orphan explicitly before retrying; this migration does not clear or delete records.';
  END IF;

  CREATE INDEX "slots_held_by_user_id_idx" ON "slots"("held_by_user_id");

  ALTER TABLE "slots" ADD CONSTRAINT "slots_held_by_user_id_fkey"
    FOREIGN KEY ("held_by_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
END $$;
