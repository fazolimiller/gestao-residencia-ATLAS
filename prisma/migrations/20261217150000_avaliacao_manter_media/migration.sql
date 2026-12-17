-- Avaliação: "Manter" grava só a média (1 a 10) da avaliação anterior do mesmo avaliador ao mesmo
-- residente, sem notas por pergunta, e guarda de qual rodada ela veio.
ALTER TABLE "form_response" ADD COLUMN "keptFromId" TEXT,
ADD COLUMN "keptScore" DECIMAL(4,2);

ALTER TABLE "form_response" ADD CONSTRAINT "form_response_keptFromId_fkey" FOREIGN KEY ("keptFromId") REFERENCES "form_round"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A média mantida vai de 1 a 10 e não convive com "optou por não avaliar".
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_kept_score_check"
  CHECK ("keptScore" IS NULL OR ("keptScore" BETWEEN 1 AND 10 AND "skipped" = false));
