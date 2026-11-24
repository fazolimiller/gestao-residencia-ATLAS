-- O rascunho/publicado passa a valer por atribuição (como nas escalas diárias),
-- para que adicionar alguém depois da publicação não publique nada sem querer.
ALTER TABLE "shift_assignment" ADD COLUMN "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT';

UPDATE "shift_assignment" a
SET "status" = s."status"
FROM "shift" s
WHERE a."shiftId" = s."id";

ALTER TABLE "shift" DROP COLUMN "status";
ALTER TABLE "shift" DROP COLUMN "publishedAt";
