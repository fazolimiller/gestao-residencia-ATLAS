-- AlterTable
ALTER TABLE "form_round" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "archivedById" TEXT;
ALTER TABLE "form_round" ADD CONSTRAINT "form_round_archived_check" CHECK ("archivedAt" IS NULL OR "status" = 'FINALIZED');
