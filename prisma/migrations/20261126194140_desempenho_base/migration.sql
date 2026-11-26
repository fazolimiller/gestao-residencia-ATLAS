-- CreateTable
CREATE TABLE "academic_term" (
    "id" TEXT NOT NULL,
    "academicYear" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "academic_term_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "passingGrade" DECIMAL(4,2) NOT NULL DEFAULT 7,
    "coordinatorWeight" INTEGER NOT NULL DEFAULT 10,
    "preceptorWeight" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "academic_term_academicYear_number_key" ON "academic_term"("academicYear", "number");

-- Quadrimestre: 1º, 2º ou 3º; ano da residência plausível.
ALTER TABLE "academic_term" ADD CONSTRAINT "academic_term_number_check" CHECK ("number" BETWEEN 1 AND 3);
ALTER TABLE "academic_term" ADD CONSTRAINT "academic_term_year_check" CHECK ("academicYear" BETWEEN 2000 AND 2100);

-- Parâmetros: linha única com os valores decididos pela coordenação.
ALTER TABLE "performance_settings" ADD CONSTRAINT "performance_settings_singleton" CHECK ("id" = 'default');
ALTER TABLE "performance_settings" ADD CONSTRAINT "performance_settings_grade_check" CHECK ("passingGrade" BETWEEN 0 AND 10);
ALTER TABLE "performance_settings" ADD CONSTRAINT "performance_settings_weights_check" CHECK ("coordinatorWeight" >= 1 AND "preceptorWeight" >= 1);
INSERT INTO "performance_settings" ("id", "passingGrade", "coordinatorWeight", "preceptorWeight", "updatedAt")
VALUES ('default', 7, 10, 1, CURRENT_TIMESTAMP);
