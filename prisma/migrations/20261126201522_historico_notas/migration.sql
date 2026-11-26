-- CreateTable
CREATE TABLE "term_grade" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "residentYear" "ResidentYear" NOT NULL,
    "coordinatorExam" DECIMAL(4,2),
    "sbaExam" DECIMAL(4,2),
    "practical" DECIMAL(4,2),
    "ethical" DECIMAL(4,2),
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "term_grade_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "term_grade_residentId_idx" ON "term_grade"("residentId");

-- CreateIndex
CREATE UNIQUE INDEX "term_grade_termId_residentId_key" ON "term_grade"("termId", "residentId");

-- AddForeignKey
ALTER TABLE "term_grade" ADD CONSTRAINT "term_grade_termId_fkey" FOREIGN KEY ("termId") REFERENCES "academic_term"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "term_grade" ADD CONSTRAINT "term_grade_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "resident_profile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Notas sempre entre 0 e 10.
ALTER TABLE "term_grade" ADD CONSTRAINT "term_grade_range_check" CHECK (
  ("coordinatorExam" IS NULL OR "coordinatorExam" BETWEEN 0 AND 10) AND
  ("sbaExam" IS NULL OR "sbaExam" BETWEEN 0 AND 10) AND
  ("practical" IS NULL OR "practical" BETWEEN 0 AND 10) AND
  ("ethical" IS NULL OR "ethical" BETWEEN 0 AND 10)
);
