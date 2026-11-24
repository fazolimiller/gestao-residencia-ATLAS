-- Escala do mês: o plantão passa a ser único por dia e tipo, sem vagas e sem local obrigatório.

-- Plantões antigos podem ter repetido (dia, tipo) em locais diferentes: junta as atribuições no primeiro.
UPDATE "shift_assignment" a
SET "shiftId" = keep.id
FROM "shift" s
JOIN (
  SELECT DISTINCT ON ("date", "kind") "id", "date", "kind"
  FROM "shift" ORDER BY "date", "kind", "createdAt"
) keep ON keep."date" = s."date" AND keep."kind" = s."kind"
WHERE a."shiftId" = s."id" AND s."id" <> keep."id"
  AND NOT EXISTS (
    SELECT 1 FROM "shift_assignment" b WHERE b."shiftId" = keep.id AND b."residentId" = a."residentId"
  );

DELETE FROM "shift" s
USING (
  SELECT DISTINCT ON ("date", "kind") "id", "date", "kind"
  FROM "shift" ORDER BY "date", "kind", "createdAt"
) keep
WHERE s."date" = keep."date" AND s."kind" = keep."kind" AND s."id" <> keep."id";

ALTER TABLE "shift" DROP CONSTRAINT IF EXISTS "shift_vagas_ck";
ALTER TABLE "shift" DROP COLUMN "slots";
ALTER TABLE "shift" ALTER COLUMN "siteId" DROP NOT NULL;
UPDATE "shift" SET "siteId" = NULL;

CREATE UNIQUE INDEX "shift_date_kind_key" ON "shift"("date", "kind");
