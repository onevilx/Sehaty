-- Preserve every existing message by moving messages from duplicate OPEN
-- sessions into the oldest OPEN session for the same booking.
WITH ranked_open_sessions AS (
  SELECT
    id,
    FIRST_VALUE(id) OVER (
      PARTITION BY booking_id
      ORDER BY opened_at ASC, id ASC
    ) AS canonical_id
  FROM chat_sessions
  WHERE status = 'OPEN'
)
UPDATE chat_messages AS message
SET session_id = ranked.canonical_id
FROM ranked_open_sessions AS ranked
WHERE message.session_id = ranked.id
  AND ranked.id <> ranked.canonical_id;

-- Duplicate sessions are now empty and can be removed safely.
WITH ranked_open_sessions AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY booking_id
      ORDER BY opened_at ASC, id ASC
    ) AS session_rank
  FROM chat_sessions
  WHERE status = 'OPEN'
)
DELETE FROM chat_sessions AS session
USING ranked_open_sessions AS ranked
WHERE session.id = ranked.id
  AND ranked.session_rank > 1;

-- PostgreSQL partial uniqueness allows historical CLOSED/IDLE sessions while
-- guaranteeing that a booking can have only one active OPEN session.
CREATE UNIQUE INDEX "chat_sessions_one_open_per_booking_key"
ON chat_sessions (booking_id)
WHERE status = 'OPEN';
