-- CreateEnum
CREATE TYPE "AttendanceKind" AS ENUM ('ABSENCE', 'LATENESS');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "attendance_record" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "kind" "AttendanceKind" NOT NULL,
    "occurredOn" DATE NOT NULL,
    "residentYear" "ResidentYear" NOT NULL,
    "expectedMinute" INTEGER,
    "arrivalMinute" INTEGER,
    "lateMinutes" INTEGER,
    "comment" TEXT,
    "status" "AttendanceStatus" NOT NULL DEFAULT 'PENDING',
    "justified" BOOLEAN,
    "reporterId" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_record_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_record_status_createdAt_idx" ON "attendance_record"("status", "createdAt");

-- CreateIndex
CREATE INDEX "attendance_record_residentId_occurredOn_idx" ON "attendance_record"("residentId", "occurredOn");

-- CreateIndex
CREATE INDEX "attendance_record_reporterId_createdAt_idx" ON "attendance_record"("reporterId", "createdAt");

-- AddForeignKey
ALTER TABLE "attendance_record" ADD CONSTRAINT "attendance_record_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_record" ADD CONSTRAINT "attendance_record_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_record" ADD CONSTRAINT "attendance_record_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
