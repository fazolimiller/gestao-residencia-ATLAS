-- As pastas "Modelos" e suas categorias passam a ser pastas comuns (só a coordenação gerencia pastas, então a trava não tinha função).
ALTER TABLE "folder" DROP COLUMN "locked";
