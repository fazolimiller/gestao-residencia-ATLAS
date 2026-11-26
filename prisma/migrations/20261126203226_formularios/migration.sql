-- CreateEnum
CREATE TYPE "FormKind" AS ENUM ('EVALUATION', 'FEEDBACK');

-- CreateTable
CREATE TABLE "form_version" (
    "id" TEXT NOT NULL,
    "kind" "FormKind" NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "allowComment" BOOLEAN NOT NULL DEFAULT true,
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "form_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_question" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "form_question_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "form_version_kind_version_key" ON "form_version"("kind", "version");

-- CreateIndex
CREATE UNIQUE INDEX "form_question_versionId_position_key" ON "form_question"("versionId", "position");

-- AddForeignKey
ALTER TABLE "form_question" ADD CONSTRAINT "form_question_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "form_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- No máximo um rascunho por tipo de formulário.
CREATE UNIQUE INDEX "form_version_one_draft_per_kind" ON "form_version"("kind") WHERE "publishedAt" IS NULL;
ALTER TABLE "form_version" ADD CONSTRAINT "form_version_version_check" CHECK ("version" >= 1);
ALTER TABLE "form_question" ADD CONSTRAINT "form_question_position_check" CHECK ("position" >= 1);

-- Versão 1 da Avaliação: os seis pontos definidos pela coordenação (perguntas detalhadas virão depois).
INSERT INTO "form_version" ("id", "kind", "version", "title", "instructions", "allowComment", "publishedAt", "updatedAt")
VALUES ('form-avaliacao-v1', 'EVALUATION', 1, 'Avaliação do residente',
  'Avalie o residente no quadrimestre em cada ponto abaixo, de 1 (Muito insatisfatório) a 5 (Excelente).',
  true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "form_question" ("id", "versionId", "position", "title", "description") VALUES
  ('form-avaliacao-v1-1', 'form-avaliacao-v1', 1, 'Responsabilidade', NULL),
  ('form-avaliacao-v1-2', 'form-avaliacao-v1', 2, 'Assiduidade e pontualidade', NULL),
  ('form-avaliacao-v1-3', 'form-avaliacao-v1', 3, 'Cumprimento das tarefas', NULL),
  ('form-avaliacao-v1-4', 'form-avaliacao-v1', 4, 'Comprometimento com o programa', NULL),
  ('form-avaliacao-v1-5', 'form-avaliacao-v1', 5, 'Comunicação e relacionamento interpessoal', NULL),
  ('form-avaliacao-v1-6', 'form-avaliacao-v1', 6, 'Comportamento ético e integração com a equipe', NULL);

-- Versão 1 do Feedback: três dimensões; os itens de cada uma aparecem como subtítulo (uma nota por dimensão).
INSERT INTO "form_version" ("id", "kind", "version", "title", "instructions", "allowComment", "publishedAt", "updatedAt")
VALUES ('form-feedback-v1', 'FEEDBACK', 1, 'Feedback ao preceptor',
  'Avalie o preceptor no quadrimestre em cada dimensão abaixo, de 1 (Muito insatisfatório) a 5 (Excelente). Se não trabalhou com este preceptor, você pode optar por não avaliá-lo.',
  true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
INSERT INTO "form_question" ("id", "versionId", "position", "title", "description") VALUES
  ('form-feedback-v1-1', 'form-feedback-v1', 1, 'Qualidade do ensino e transmissão do conhecimento',
   E'Conhecimento técnico do preceptor e capacidade de transmiti-lo aos médicos em especialização.\nExplica conceitos e fundamenta as condutas.\nEstimula o raciocínio clínico e o pensamento crítico.\nOferece oportunidades de aprendizado durante as atividades.'),
  ('form-feedback-v1-2', 'form-feedback-v1', 2, 'Supervisão e acessibilidade',
   E'Envolvimento do staff na formação prática do residente.\nOferece supervisão adequada ao nível de experiência do residente.\nEstá disponível para orientar e esclarecer dúvidas.\nFornece feedback construtivo sobre o desempenho.\nEstimula autonomia progressiva, respeitando os limites de segurança.\nDemonstra interesse no desenvolvimento técnico do residente.'),
  ('form-feedback-v1-3', 'form-feedback-v1', 3, 'Profissionalismo e ética',
   E'Postura do staff e sua contribuição para um ambiente educacional saudável.\nTrata os residentes com respeito e cordialidade.\nMantém postura ética e profissional.\nDemonstra abertura ao diálogo e a diferentes opiniões.\nEstimula um ambiente de aprendizado seguro, sem constrangimentos.\nApresenta postura colaborativa e bom relacionamento com a equipe.');
