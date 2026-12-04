-- Ocorrências: opção anônima (autor oculto, identificável só com justificativa e auditoria) e pessoa envolvida opcional.
-- AlterTable
ALTER TABLE "occurrence" ADD COLUMN     "anonymous" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "involvedId" DROP NOT NULL;

