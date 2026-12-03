-- CreateEnum
CREATE TYPE "RoomFileCategory" AS ENUM ('SCHEDULE', 'REFERENCE', 'OTHER');

-- AlterTable
ALTER TABLE "File" ADD COLUMN "category" "RoomFileCategory" NOT NULL DEFAULT 'OTHER';

-- CreateIndex
CREATE INDEX "File_roomId_category_createdAt_idx" ON "File"("roomId", "category", "createdAt");
