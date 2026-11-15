BEGIN;

CREATE TEMP TABLE queue_demo_seed (
  seed_no integer PRIMARY KEY,
  patient_name text NOT NULL,
  resource_id text NOT NULL,
  position integer NOT NULL,
  queue_status text NOT NULL,
  booking_status text NOT NULL,
  arrival_at timestamp NOT NULL
) ON COMMIT DROP;

INSERT INTO queue_demo_seed (
  seed_no,
  patient_name,
  resource_id,
  position,
  queue_status,
  booking_status,
  arrival_at
)
VALUES
  (1,  'Salma Bennis',       '70000000-0000-4000-8000-000000000002', 2,  'CALLED',      'IN_QUEUE',    '2026-11-12 08:40:00'),
  (2,  'Rachid Meknassi',    '70000000-0000-4000-8000-000000000002', 3,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:50:00'),
  (3,  'Asmae Rami',         '70000000-0000-4000-8000-000000000002', 4,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:51:00'),
  (4,  'Khalid Naciri',      '70000000-0000-4000-8000-000000000002', 5,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:52:00'),
  (5,  'Houda Fassi',        '70000000-0000-4000-8000-000000000002', 6,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:53:00'),
  (6,  'Mehdi Amrani',       '70000000-0000-4000-8000-000000000002', 7,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:54:00'),
  (7,  'Leila Rami',         '70000000-0000-4000-8000-000000000002', 8,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:55:00'),
  (8,  'Hassan Idrissi',     '70000000-0000-4000-8000-000000000002', 9,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:56:00'),
  (9,  'Meryem Alaoui',      '70000000-0000-4000-8000-000000000002', 10, 'WAITING',     'IN_QUEUE',    '2026-11-12 08:57:00'),
  (10, 'Hicham Bennani',     '70000000-0000-4000-8000-000000000003', 1,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:50:00'),
  (11, 'Imane Slaoui',       '70000000-0000-4000-8000-000000000003', 2,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:51:00'),
  (12, 'Zineb Idrissi',      '70000000-0000-4000-8000-000000000004', 1,  'IN_PROGRESS', 'IN_PROGRESS', '2026-11-12 08:45:00'),
  (13, 'Yassine Alaoui',     '70000000-0000-4000-8000-000000000004', 2,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:50:00'),
  (14, 'Rim Tazi',           '70000000-0000-4000-8000-000000000004', 3,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:51:00'),
  (15, 'Nawal Kadiri',       '70000000-0000-4000-8000-000000000004', 4,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:52:00'),
  (16, 'Karim El Amrani',    '70000000-0000-4000-8000-000000000004', 5,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:53:00'),
  (17, 'Adil Berrada',       '70000000-0000-4000-8000-000000000006', 1,  'CALLED',      'IN_QUEUE',    '2026-11-12 08:50:00'),
  (18, 'Samira Saadi',       '70000000-0000-4000-8000-000000000006', 2,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:50:00'),
  (19, 'Farah Rifai',        '70000000-0000-4000-8000-000000000006', 3,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:51:00'),
  (20, 'Amal Chraibi',       '70000000-0000-4000-8000-000000000006', 4,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:52:00'),
  (21, 'Reda Benjelloun',    '70000000-0000-4000-8000-000000000006', 5,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:53:00'),
  (22, 'Ghita El Mansouri',  '70000000-0000-4000-8000-000000000006', 6,  'WAITING',     'IN_QUEUE',    '2026-11-12 08:54:00');

INSERT INTO resources (
  id,
  clinic_id,
  type,
  name,
  status,
  avg_service_min,
  created_at,
  updated_at
)
VALUES
  ('70000000-0000-4000-8000-000000000003', '70000000-0000-4000-8000-000000000001', 'DOCTOR',  'Abderrahmane Abdoullah', 'PAUSED', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('70000000-0000-4000-8000-000000000004', '70000000-0000-4000-8000-000000000001', 'DOCTOR',  'Abderrahmane Sebban',    'ONLINE', 18, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('70000000-0000-4000-8000-000000000005', '70000000-0000-4000-8000-000000000001', 'MACHINE', 'ECG Machine',             'ONLINE', 15, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('70000000-0000-4000-8000-000000000006', '70000000-0000-4000-8000-000000000001', 'MACHINE', 'Ultrasound Machine',      'ONLINE', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  type = EXCLUDED.type,
  status = EXCLUDED.status,
  avg_service_min = EXCLUDED.avg_service_min,
  updated_at = CURRENT_TIMESTAMP;

UPDATE resources
SET
  name = 'Youssef Talai',
  type = 'DOCTOR',
  status = 'ONLINE',
  avg_service_min = 20,
  updated_at = CURRENT_TIMESTAMP
WHERE id = '70000000-0000-4000-8000-000000000002';

UPDATE users
SET full_name = 'Amina El Fassi'
WHERE id = '71000000-0000-4000-8000-000000000001';

UPDATE bookings
SET status = 'IN_PROGRESS'
WHERE id = '73000000-0000-4000-8000-000000000001';

UPDATE queue_entries
SET
  position = 1,
  status = 'IN_PROGRESS',
  enqueued_at = '2026-11-12 08:20:00'
WHERE booking_id = '73000000-0000-4000-8000-000000000001';

DELETE FROM queue_entries
WHERE booking_id IN (
  '73000000-0000-4000-8000-000000000003',
  '73000000-0000-4000-8000-000000000004',
  '73000000-0000-4000-8000-000000000005'
);

UPDATE bookings
SET status = 'APPROVED'
WHERE id IN (
  '73000000-0000-4000-8000-000000000003',
  '73000000-0000-4000-8000-000000000004',
  '73000000-0000-4000-8000-000000000005'
);

DELETE FROM queue_entries WHERE id LIKE '77000000-0000-4000-8000-%';
DELETE FROM bookings WHERE id LIKE '76000000-0000-4000-8000-%';
DELETE FROM slots WHERE id LIKE '75000000-0000-4000-8000-%';

INSERT INTO users (
  id,
  email,
  full_name,
  locale,
  twofa_enabled,
  created_at
)
SELECT
  '74000000-0000-4000-8000-' || lpad(seed_no::text, 12, '0'),
  'queue.patient' || lpad(seed_no::text, 2, '0') || '@sehaty.test',
  patient_name,
  'en',
  false,
  CURRENT_TIMESTAMP
FROM queue_demo_seed
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  full_name = EXCLUDED.full_name;

INSERT INTO slots (
  id,
  resource_id,
  start_at,
  end_at,
  status,
  created_at,
  updated_at
)
SELECT
  '75000000-0000-4000-8000-' || lpad(seed_no::text, 12, '0'),
  resource_id,
  arrival_at + seed_no * interval '1 second',
  arrival_at + seed_no * interval '1 second' + interval '30 minutes',
  'BOOKED',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM queue_demo_seed;

INSERT INTO bookings (
  id,
  patient_id,
  resource_id,
  slot_id,
  type,
  status,
  created_at
)
SELECT
  '76000000-0000-4000-8000-' || lpad(seed_no::text, 12, '0'),
  '74000000-0000-4000-8000-' || lpad(seed_no::text, 12, '0'),
  resource_id,
  '75000000-0000-4000-8000-' || lpad(seed_no::text, 12, '0'),
  'consultation',
  booking_status,
  arrival_at
FROM queue_demo_seed;

INSERT INTO queue_entries (
  id,
  booking_id,
  resource_id,
  position,
  status,
  enqueued_at
)
SELECT
  '77000000-0000-4000-8000-' || lpad(seed_no::text, 12, '0'),
  '76000000-0000-4000-8000-' || lpad(seed_no::text, 12, '0'),
  resource_id,
  position,
  queue_status,
  arrival_at
FROM queue_demo_seed;

COMMIT;
