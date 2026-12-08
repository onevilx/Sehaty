/*
  Warnings:

  - A unique constraint covering the columns `[booking_id]` on the table `queue_entries` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[resource_id,position]` on the table `queue_entries` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "queue_entries_booking_id_key" ON "queue_entries"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "queue_entries_resource_id_position_key" ON "queue_entries"("resource_id", "position");
