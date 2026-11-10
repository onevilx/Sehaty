-- CreateTable
CREATE TABLE "consultations" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "doctor_user_id" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "instructions" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "consultations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics_visits" (
    "booking_id" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "called_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "wait_min" DOUBLE PRECISION,

    CONSTRAINT "analytics_visits_pkey" PRIMARY KEY ("booking_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "consultations_booking_id_key" ON "consultations"("booking_id");

-- CreateIndex
CREATE INDEX "consultations_doctor_user_id_idx" ON "consultations"("doctor_user_id");

-- CreateIndex
CREATE INDEX "analytics_visits_called_at_idx" ON "analytics_visits"("called_at");

-- CreateIndex
CREATE INDEX "analytics_visits_completed_at_resource_id_idx" ON "analytics_visits"("completed_at", "resource_id");

-- AddForeignKey
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_doctor_user_id_fkey" FOREIGN KEY ("doctor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

