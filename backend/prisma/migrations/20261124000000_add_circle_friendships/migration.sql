-- Keep the direction of the request while enforcing one row per unordered pair.
BEGIN;

CREATE TYPE "FriendshipStatus" AS ENUM ('PENDING', 'ACCEPTED');

CREATE TABLE "friendships" (
    "id" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "addressee_id" TEXT NOT NULL,
    "status" "FriendshipStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "friendships_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "friendships_not_self" CHECK ("requester_id" <> "addressee_id"),
    CONSTRAINT "friendships_requester_id_fkey" FOREIGN KEY ("requester_id")
        REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "friendships_addressee_id_fkey" FOREIGN KEY ("addressee_id")
        REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "friendships_requester_id_status_idx"
    ON "friendships"("requester_id", "status");
CREATE INDEX "friendships_addressee_id_status_idx"
    ON "friendships"("addressee_id", "status");
CREATE UNIQUE INDEX "friendships_unique_pair" ON "friendships" (
    (LEAST("requester_id", "addressee_id")),
    (GREATEST("requester_id", "addressee_id"))
);

COMMIT;
