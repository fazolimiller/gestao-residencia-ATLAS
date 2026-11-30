-- AlterTable
ALTER TABLE "user" ADD COLUMN     "deactivatedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "retention_run" (
    "day" TEXT NOT NULL,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "summary" JSONB,

    CONSTRAINT "retention_run_pkey" PRIMARY KEY ("day")
);

-- Contas já desativadas: a data mais próxima que temos é a última alteração da conta.
UPDATE "user" SET "deactivatedAt" = "updatedAt" WHERE "active" = false AND "deactivatedAt" IS NULL;
