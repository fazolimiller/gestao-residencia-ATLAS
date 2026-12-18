-- Validade da notificação: depois dela, some do sino (ex.: aviso de Feedback finalizado, 6 meses).
ALTER TABLE "notification" ADD COLUMN "expiresAt" TIMESTAMP(3);

-- Feedback finalizado antes deste aviso existir (últimos 6 meses): o staff ativo, menos quem finalizou,
-- recebe o aviso agora, com validade de 6 meses a partir da finalização.
INSERT INTO "notification" ("id", "userId", "type", "message", "link", "expiresAt", "createdAt")
SELECT
  gen_random_uuid()::text,
  u."id",
  'FEEDBACK_FINALIZED',
  'O Feedback do ' || r."period" || 'º Semestre de ' || r."academicYear" || '/' || (r."academicYear" + 1)
    || ' foi finalizado: o seu resultado já pode ser visto.',
  '/desempenho/feedback',
  r."finalizedAt" + INTERVAL '6 months',
  CURRENT_TIMESTAMP
FROM "form_round" r
JOIN "user" u ON u."active" = true AND u."role" IN ('COORDINATOR', 'PRECEPTOR')
WHERE r."kind" = 'FEEDBACK'
  AND r."status" = 'FINALIZED'
  AND r."finalizedAt" > CURRENT_TIMESTAMP - INTERVAL '6 months'
  AND (r."finalizedById" IS NULL OR u."id" <> r."finalizedById");
