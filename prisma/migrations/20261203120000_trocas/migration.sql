-- Trocas (Escalas › Trocas): pedidos de troca em texto livre, respondidos pela coordenação. Só registro.
-- CreateEnum
CREATE TYPE "SwapStatus" AS ENUM ('PENDING', 'GRANTED', 'DENIED', 'CANCELLED');

-- CreateTable
CREATE TABLE "swap_request" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "status" "SwapStatus" NOT NULL DEFAULT 'PENDING',
    "response" TEXT,
    "respondedById" TEXT,
    "respondedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "swap_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "swap_request_attachment" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "swap_request_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "swap_request_residentId_createdAt_idx" ON "swap_request"("residentId", "createdAt");

-- CreateIndex
CREATE INDEX "swap_request_status_createdAt_idx" ON "swap_request"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "swap_request_attachment_storageKey_key" ON "swap_request_attachment"("storageKey");

-- CreateIndex
CREATE INDEX "swap_request_attachment_requestId_idx" ON "swap_request_attachment"("requestId");

-- AddForeignKey
ALTER TABLE "swap_request" ADD CONSTRAINT "swap_request_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "swap_request" ADD CONSTRAINT "swap_request_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "swap_request_attachment" ADD CONSTRAINT "swap_request_attachment_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "swap_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

