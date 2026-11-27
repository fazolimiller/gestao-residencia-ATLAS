-- Anos da residência passam de ME1-ME3 para R1-R3 (renomeia os valores, sem perder dados).
ALTER TYPE "ResidentYear" RENAME VALUE 'ME1' TO 'R1';
ALTER TYPE "ResidentYear" RENAME VALUE 'ME2' TO 'R2';
ALTER TYPE "ResidentYear" RENAME VALUE 'ME3' TO 'R3';
