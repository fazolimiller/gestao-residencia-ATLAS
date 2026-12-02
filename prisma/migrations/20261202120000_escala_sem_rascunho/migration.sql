-- Escala sem rascunho (02/12/2026): o que entra na Escala do mês já vale para todos.
-- Tudo o que estava em rascunho passa a valer (a coluna de status deixa de existir),
-- e o histórico de publicações do mês sai junto com o botão "Publicar escala do mês".

-- AlterTable
ALTER TABLE "daily_assignment" DROP COLUMN "status";

-- AlterTable
ALTER TABLE "shift_assignment" DROP COLUMN "status";

-- DropTable
DROP TABLE "schedule_publication";

-- DropEnum
DROP TYPE "PublicationStatus";
