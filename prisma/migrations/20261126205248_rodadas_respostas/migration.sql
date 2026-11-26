-- CreateEnum
CREATE TYPE "RoundStatus" AS ENUM ('OPEN', 'FINALIZED');

-- CreateTable
CREATE TABLE "form_round" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "kind" "FormKind" NOT NULL,
    "versionId" TEXT NOT NULL,
    "deadline" DATE NOT NULL,
    "status" "RoundStatus" NOT NULL DEFAULT 'OPEN',
    "openedById" TEXT,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalizedById" TEXT,
    "finalizedAt" TIMESTAMP(3),
    "gradesPublishedAt" TIMESTAMP(3),

    CONSTRAINT "form_round_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_response" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "respondentId" TEXT NOT NULL,
    "respondentRole" "Role" NOT NULL,
    "targetId" TEXT NOT NULL,
    "skipped" BOOLEAN NOT NULL DEFAULT false,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "form_response_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_answer" (
    "responseId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,

    CONSTRAINT "form_answer_pkey" PRIMARY KEY ("responseId","questionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "form_round_termId_kind_key" ON "form_round"("termId", "kind");

-- CreateIndex
CREATE INDEX "form_response_roundId_targetId_idx" ON "form_response"("roundId", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "form_response_roundId_respondentId_targetId_key" ON "form_response"("roundId", "respondentId", "targetId");

-- AddForeignKey
ALTER TABLE "form_round" ADD CONSTRAINT "form_round_termId_fkey" FOREIGN KEY ("termId") REFERENCES "academic_term"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_round" ADD CONSTRAINT "form_round_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "form_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "form_round"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_respondentId_fkey" FOREIGN KEY ("respondentId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_answer" ADD CONSTRAINT "form_answer_responseId_fkey" FOREIGN KEY ("responseId") REFERENCES "form_response"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_answer" ADD CONSTRAINT "form_answer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "form_question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Nota de 1 a 5; quem optou por não avaliar não tem notas nem comentário.
ALTER TABLE "form_answer" ADD CONSTRAINT "form_answer_score_check" CHECK ("score" BETWEEN 1 AND 5);
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_skip_check" CHECK (NOT "skipped" OR "comment" IS NULL);
ALTER TABLE "form_response" ADD CONSTRAINT "form_response_not_self_check" CHECK ("respondentId" <> "targetId");
ALTER TABLE "form_round" ADD CONSTRAINT "form_round_finalized_check" CHECK (("status" = 'FINALIZED') = ("finalizedAt" IS NOT NULL));
