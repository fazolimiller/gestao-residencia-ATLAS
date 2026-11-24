-- CreateEnum
CREATE TYPE "RotationType" AS ENUM ('STAGE', 'VACATION');

-- CreateEnum
CREATE TYPE "ShiftKind" AS ENUM ('H7_19', 'H7_22', 'STANDBY');

-- CreateEnum
CREATE TYPE "PublicationStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "LeaveOrigin" AS ENUM ('PLANNED', 'REQUESTED');

-- CreateEnum
CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LeaveDayType" AS ENUM ('SATURDAY', 'SUNDAY', 'HOLIDAY', 'NIGHT_SHIFT');

-- CreateTable
CREATE TABLE "rotation" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "type" "RotationType" NOT NULL,
    "siteId" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shift" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" "ShiftKind" NOT NULL,
    "siteId" TEXT NOT NULL,
    "slots" INTEGER NOT NULL DEFAULT 1,
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shift_assignment" (
    "id" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shift_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_assignment" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "siteId" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_publication" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "publishedById" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "shifts" INTEGER NOT NULL,
    "dailyAssignments" INTEGER NOT NULL,

    CONSTRAINT "schedule_publication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_rule" (
    "id" TEXT NOT NULL,
    "year" "ResidentYear" NOT NULL,
    "dayType" "LeaveDayType" NOT NULL,
    "offsetDays" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isExample" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_request" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "origin" "LeaveOrigin" NOT NULL,
    "status" "LeaveStatus" NOT NULL,
    "leaveType" TEXT,
    "justification" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "shiftAssignmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rotation_residentId_startDate_idx" ON "rotation"("residentId", "startDate");

-- CreateIndex
CREATE INDEX "shift_date_idx" ON "shift"("date");

-- CreateIndex
CREATE INDEX "shift_assignment_residentId_idx" ON "shift_assignment"("residentId");

-- CreateIndex
CREATE UNIQUE INDEX "shift_assignment_shiftId_residentId_key" ON "shift_assignment"("shiftId", "residentId");

-- CreateIndex
CREATE INDEX "daily_assignment_date_idx" ON "daily_assignment"("date");

-- CreateIndex
CREATE UNIQUE INDEX "daily_assignment_date_siteId_residentId_key" ON "daily_assignment"("date", "siteId", "residentId");

-- CreateIndex
CREATE INDEX "schedule_publication_month_idx" ON "schedule_publication"("month");

-- CreateIndex
CREATE UNIQUE INDEX "leave_rule_year_dayType_key" ON "leave_rule"("year", "dayType");

-- CreateIndex
CREATE INDEX "leave_request_residentId_startDate_idx" ON "leave_request"("residentId", "startDate");

-- AddForeignKey
ALTER TABLE "rotation" ADD CONSTRAINT "rotation_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "resident_profile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rotation" ADD CONSTRAINT "rotation_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift" ADD CONSTRAINT "shift_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_assignment" ADD CONSTRAINT "shift_assignment_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_assignment" ADD CONSTRAINT "shift_assignment_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "resident_profile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_assignment" ADD CONSTRAINT "daily_assignment_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_assignment" ADD CONSTRAINT "daily_assignment_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "resident_profile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_request" ADD CONSTRAINT "leave_request_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "resident_profile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_request" ADD CONSTRAINT "leave_request_shiftAssignmentId_fkey" FOREIGN KEY ("shiftAssignmentId") REFERENCES "shift_assignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Integridade: início não pode ser depois do fim; plantão precisa de ao menos 1 vaga.
ALTER TABLE "rotation" ADD CONSTRAINT "rotation_datas_ck" CHECK ("endDate" >= "startDate");
ALTER TABLE "leave_request" ADD CONSTRAINT "leave_request_datas_ck" CHECK ("endDate" >= "startDate");
ALTER TABLE "shift" ADD CONSTRAINT "shift_vagas_ck" CHECK ("slots" >= 1);
ALTER TABLE "leave_rule" ADD CONSTRAINT "leave_rule_dias_ck" CHECK ("offsetDays" BETWEEN 0 AND 7);
