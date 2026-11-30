-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'GRADUATE';

-- CreateTable
CREATE TABLE "annual_rollover" (
    "cycleYear" INTEGER NOT NULL,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "summary" JSONB NOT NULL,

    CONSTRAINT "annual_rollover_pkey" PRIMARY KEY ("cycleYear")
);
