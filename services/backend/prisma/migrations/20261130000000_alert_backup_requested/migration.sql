-- AlterTable
ALTER TABLE "Alert" ADD COLUMN "backupRequestedAt" TIMESTAMP(3);
ALTER TABLE "Alert" ADD COLUMN "backupRequestedBy" TEXT;
