-- CreateEnum
CREATE TYPE "LeavePeriod" AS ENUM ('FULL', 'MORNING', 'AFTERNOON');

-- AlterTable
ALTER TABLE "leave_request" ADD COLUMN     "period" "LeavePeriod" NOT NULL DEFAULT 'FULL';

-- AlterTable
ALTER TABLE "site" ADD COLUMN     "color" TEXT;
