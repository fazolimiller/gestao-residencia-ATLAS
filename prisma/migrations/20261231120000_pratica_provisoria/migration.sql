-- Prática provisória: enquanto não há o checklist da Avaliação Prática, a nota Prática vem das perguntas
-- psicomotoras da Avaliação e a Ético-profissional, das demais. Liga e desliga em Quadrimestres.
ALTER TABLE "performance_settings" ADD COLUMN "practicalFromEvaluation" BOOLEAN NOT NULL DEFAULT true;

-- Se as notas publicadas pela rodada saíram divididas (Prática e Ético-profissional).
ALTER TABLE "form_round" ADD COLUMN "gradesSplit" BOOLEAN NOT NULL DEFAULT false;

-- Se a nota Prática gravada veio da Avaliação (e não da digitação da coordenação).
ALTER TABLE "term_grade" ADD COLUMN "practicalFromEvaluation" BOOLEAN NOT NULL DEFAULT false;
