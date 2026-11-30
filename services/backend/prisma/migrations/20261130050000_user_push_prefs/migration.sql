-- AlterTable
ALTER TABLE "UserProfile" ADD COLUMN "alertPushEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "UserProfile" ADD COLUMN "chatPushEnabled" BOOLEAN NOT NULL DEFAULT true;
