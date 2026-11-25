-- Modelos deixa de ser uma seção própria: vira a pasta fixa "Modelos" na raiz da Biblioteca,
-- com as 10 categorias institucionais como subpastas fixas.
INSERT INTO "folder" ("id", "area", "name", "locked", "sortOrder")
VALUES ('pasta-modelos', 'LIBRARY', 'Modelos', true, 99);

UPDATE "folder" SET "area" = 'LIBRARY', "parentId" = 'pasta-modelos' WHERE "area" = 'TEMPLATES';

-- A coluna "area" deixa de existir (junto com os índices que a usavam).
DROP INDEX "folder_root_name";
ALTER TABLE "folder" DROP COLUMN "area";
DROP TYPE "RepositoryArea";

-- Nome único dentro da mesma pasta-pai, e também na raiz.
CREATE UNIQUE INDEX "folder_parentId_name_key" ON "folder"("parentId", "name");
CREATE INDEX "folder_parentId_idx" ON "folder"("parentId");
CREATE UNIQUE INDEX "folder_root_name" ON "folder" ("name") WHERE "parentId" IS NULL;
