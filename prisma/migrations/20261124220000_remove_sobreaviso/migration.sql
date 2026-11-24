-- O sobreaviso de transplante saiu da escala (o transplante passa a ser um estágio).
-- Remove os plantões de sobreaviso (as atribuições saem em cascata) e o valor do enum.
DELETE FROM "shift" WHERE "kind" = 'STANDBY';

ALTER TYPE "ShiftKind" RENAME TO "ShiftKind_old";
CREATE TYPE "ShiftKind" AS ENUM ('DAY', 'NIGHT');
ALTER TABLE "shift" ALTER COLUMN "kind" TYPE "ShiftKind" USING "kind"::text::"ShiftKind";
DROP TYPE "ShiftKind_old";
