-- O 7h às 19h em dia útil é a rotina e não é plantão. O plantão passa a ser:
--   DAY (7h às 19h, só em sábado, domingo e feriado), NIGHT (19h às 22h) e STANDBY (sobreaviso).
ALTER TYPE "ShiftKind" RENAME VALUE 'H7_19' TO 'DAY';
ALTER TYPE "ShiftKind" RENAME VALUE 'H7_22' TO 'NIGHT';

-- Remove plantões diurnos cadastrados em dia útil (as atribuições e folgas planejadas saem em cascata).
DELETE FROM "shift"
WHERE "kind" = 'DAY'
  AND EXTRACT(DOW FROM "date") BETWEEN 1 AND 5
  AND "date" NOT IN (SELECT "date" FROM "holiday");
