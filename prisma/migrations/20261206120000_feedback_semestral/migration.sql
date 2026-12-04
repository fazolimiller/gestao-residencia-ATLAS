-- Feedback semestral, com perguntas abertas, N/A e julgamento das respostas pela coordenação.
-- A Avaliação continua por quadrimestre.

-- CreateEnum
CREATE TYPE "QuestionKind" AS ENUM ('SCALE', 'TEXT');

-- CreateEnum
CREATE TYPE "ResponseReview" AS ENUM ('PENDING', 'APPROVED', 'INVALIDATED');

-- As rodadas do Feedback existentes eram só de teste (nenhuma resposta real): saem, com as respostas.
DELETE FROM "form_round" WHERE "kind" = 'FEEDBACK';
-- Um rascunho do Feedback, se houver, sai para o questionário novo entrar como a próxima versão.
DELETE FROM "form_version" WHERE "kind" = 'FEEDBACK' AND "publishedAt" IS NULL;

-- Rodada: ano da residência e período (quadrimestre na Avaliação; semestre no Feedback).
ALTER TABLE "form_round" ADD COLUMN "academicYear" INTEGER,
ADD COLUMN "period" INTEGER;
UPDATE "form_round" r SET "academicYear" = t."academicYear", "period" = t."number"
FROM "academic_term" t WHERE t."id" = r."termId";
ALTER TABLE "form_round" ALTER COLUMN "academicYear" SET NOT NULL,
ALTER COLUMN "period" SET NOT NULL,
ALTER COLUMN "termId" DROP NOT NULL;

-- DropIndex
DROP INDEX "form_round_termId_kind_key";

-- CreateIndex
CREATE UNIQUE INDEX "form_round_academicYear_period_kind_key" ON "form_round"("academicYear", "period", "kind");

-- Avaliação: quadrimestre (1 a 3) ligado ao academic_term. Feedback: semestre (1 = março a agosto,
-- 2 = setembro a fevereiro), sem academic_term.
ALTER TABLE "form_round" ADD CONSTRAINT "form_round_period_check" CHECK (
  ("kind" = 'EVALUATION' AND "termId" IS NOT NULL AND "period" BETWEEN 1 AND 3)
  OR ("kind" = 'FEEDBACK' AND "termId" IS NULL AND "period" BETWEEN 1 AND 2)
);
ALTER TABLE "form_round" ADD CONSTRAINT "form_round_academic_year_check" CHECK ("academicYear" BETWEEN 2000 AND 2100);

-- Pergunta: nota ou aberta.
ALTER TABLE "form_question" ADD COLUMN "kind" "QuestionKind" NOT NULL DEFAULT 'SCALE';

-- Resposta a uma pergunta: nota (nula = N/A) ou texto.
ALTER TABLE "form_answer" ALTER COLUMN "score" DROP NOT NULL,
ADD COLUMN "text" TEXT;
ALTER TABLE "form_answer" ADD CONSTRAINT "form_answer_score_or_text_check" CHECK ("score" IS NULL OR "text" IS NULL);

-- Julgamento das respostas do Feedback.
ALTER TABLE "form_response" ADD COLUMN "review" "ResponseReview",
ADD COLUMN "reviewedAt" TIMESTAMP(3),
ADD COLUMN "reviewedById" TEXT;
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_review_skip_check" CHECK (NOT "skipped" OR "review" IS NULL);
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_reviewed_check" CHECK (
  ("review" IS NOT NULL AND "review" <> 'PENDING') = ("reviewedAt" IS NOT NULL)
);

-- Questionário novo do Feedback (5 perguntas de nota + 2 abertas), publicado como a próxima versão.
INSERT INTO "form_version" ("id", "kind", "version", "title", "instructions", "allowComment", "publishedAt", "updatedAt")
SELECT 'form-feedback-semestral', 'FEEDBACK', COALESCE(MAX("version"), 0) + 1, 'Feedback ao preceptor',
  'Pense no semestre e marque com que frequência o preceptor faz o que cada frase descreve, de 1 (Nunca) a 5 (Sempre). Marque N/A se não observou. Se não trabalhou com este preceptor, você pode optar por não avaliá-lo.',
  false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "form_version" WHERE "kind" = 'FEEDBACK';
INSERT INTO "form_question" ("id", "versionId", "position", "kind", "title", "description") VALUES
  ('form-feedback-semestral-1', 'form-feedback-semestral', 1, 'SCALE', 'Ensino e raciocínio clínico',
   'Explica e fundamenta as condutas, e usa os casos para estimular meu raciocínio em vez de só dar a resposta.'),
  ('form-feedback-semestral-2', 'form-feedback-semestral', 2, 'SCALE', 'Supervisão e segurança',
   'Está disponível quando preciso e presente nos momentos críticos (indução, via aérea, intercorrências).'),
  ('form-feedback-semestral-3', 'form-feedback-semestral', 3, 'SCALE', 'Feedback',
   'Comenta meu desempenho de forma oportuna e respeitosa e mostra como posso melhorar.'),
  ('form-feedback-semestral-4', 'form-feedback-semestral', 4, 'SCALE', 'Autonomia progressiva',
   'Me dá oportunidade de fazer procedimentos e tomar decisões de acordo com o meu nível, dentro de limites seguros.'),
  ('form-feedback-semestral-5', 'form-feedback-semestral', 5, 'SCALE', 'Ambiente e profissionalismo',
   'Me trata com respeito, mantém postura ética e cria um ambiente em que me sinto à vontade para perguntar e admitir dúvidas.'),
  ('form-feedback-semestral-6', 'form-feedback-semestral', 6, 'TEXT', 'O que este preceptor faz bem e deve continuar fazendo?', NULL),
  ('form-feedback-semestral-7', 'form-feedback-semestral', 7, 'TEXT', 'O que ele poderia começar a fazer ou fazer diferente para ensinar melhor?', NULL);
