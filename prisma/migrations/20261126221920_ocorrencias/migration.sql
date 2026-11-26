-- CreateEnum
CREATE TYPE "OccurrenceStatus" AS ENUM ('OPEN', 'ANSWERED', 'CANCELLED');

-- CreateTable
CREATE TABLE "occurrence" (
    "id" TEXT NOT NULL,
    "protocol" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "involvedId" TEXT NOT NULL,
    "otherPeople" TEXT,
    "occurredOn" DATE NOT NULL,
    "location" TEXT NOT NULL,
    "report" TEXT NOT NULL,
    "status" "OccurrenceStatus" NOT NULL DEFAULT 'OPEN',
    "response" TEXT,
    "respondedById" TEXT,
    "respondedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "occurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "occurrence_attachment" (
    "id" TEXT NOT NULL,
    "occurrenceId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "occurrence_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "occurrence_counter" (
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "occurrence_counter_pkey" PRIMARY KEY ("year")
);

-- CreateIndex
CREATE UNIQUE INDEX "occurrence_protocol_key" ON "occurrence"("protocol");

-- CreateIndex
CREATE INDEX "occurrence_reporterId_createdAt_idx" ON "occurrence"("reporterId", "createdAt");

-- CreateIndex
CREATE INDEX "occurrence_status_createdAt_idx" ON "occurrence"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "occurrence_attachment_storageKey_key" ON "occurrence_attachment"("storageKey");

-- CreateIndex
CREATE INDEX "occurrence_attachment_occurrenceId_idx" ON "occurrence_attachment"("occurrenceId");

-- AddForeignKey
ALTER TABLE "occurrence" ADD CONSTRAINT "occurrence_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occurrence" ADD CONSTRAINT "occurrence_involvedId_fkey" FOREIGN KEY ("involvedId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occurrence" ADD CONSTRAINT "occurrence_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occurrence_attachment" ADD CONSTRAINT "occurrence_attachment_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "occurrence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Coerência do fluxo: resposta só quando respondida; cancelamento só quando cancelada.
ALTER TABLE "occurrence" ADD CONSTRAINT "occurrence_answer_check" CHECK (("status" = 'ANSWERED') = ("response" IS NOT NULL AND "respondedAt" IS NOT NULL AND "respondedById" IS NOT NULL));
ALTER TABLE "occurrence" ADD CONSTRAINT "occurrence_cancel_check" CHECK (("status" = 'CANCELLED') = ("cancelledAt" IS NOT NULL));
ALTER TABLE "occurrence" ADD CONSTRAINT "occurrence_not_self_check" CHECK ("reporterId" <> "involvedId");
ALTER TABLE "occurrence_attachment" ADD CONSTRAINT "occurrence_attachment_size_check" CHECK ("sizeBytes" > 0 AND "sizeBytes" <= 10485760);
