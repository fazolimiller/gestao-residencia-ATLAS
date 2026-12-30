-- Recuperação por dimensão em cada quadrimestre: marcada ou não pela coordenação e a nota (vazia =
-- recuperação marcada, nota ainda não lançada). A nota da recuperação substitui a inicial, que fica guardada.
ALTER TABLE "term_grade" ADD COLUMN "theoryRecovery" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "theoryRecoveryGrade" DECIMAL(4,2),
ADD COLUMN "practicalRecovery" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "practicalRecoveryGrade" DECIMAL(4,2),
ADD COLUMN "ethicalRecovery" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "ethicalRecoveryGrade" DECIMAL(4,2);

-- Avaliação: coordenador que copiou a média anterior no lugar do preceptor (nulo = o próprio avaliador).
ALTER TABLE "form_response" ADD COLUMN "keptById" TEXT;
