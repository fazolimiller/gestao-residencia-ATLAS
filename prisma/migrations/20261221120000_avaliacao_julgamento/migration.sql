-- Avaliação: as respostas passam a ser julgadas pela coordenação, como no Feedback. Só as aprovadas
-- entram na nota Ético-profissional e no que o residente vê.
--
-- Respostas já gravadas (inclusive as da rodada em curso):
-- - da coordenação: aprovadas automaticamente;
-- - de preceptores, em rodadas com notas ainda não publicadas: aguardam julgamento;
-- - de preceptores, em rodadas com notas já publicadas: aprovadas (o que já foi publicado não muda).
-- Quem optou por não avaliar continua sem julgamento (não há o que julgar).
UPDATE "form_response" AS r
SET "review" = CASE
      WHEN r."respondentRole" = 'COORDINATOR' OR fr."gradesPublishedAt" IS NOT NULL THEN 'APPROVED'::"ResponseReview"
      ELSE 'PENDING'::"ResponseReview"
    END,
    "reviewedAt" = CASE
      WHEN r."respondentRole" = 'COORDINATOR' OR fr."gradesPublishedAt" IS NOT NULL THEN CURRENT_TIMESTAMP
      ELSE NULL
    END,
    "reviewedById" = CASE WHEN r."respondentRole" = 'COORDINATOR' THEN r."respondentId" ELSE NULL END
FROM "form_round" AS fr
WHERE fr."id" = r."roundId"
  AND fr."kind" = 'EVALUATION'
  AND r."skipped" = false
  AND r."review" IS NULL;
