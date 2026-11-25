-- CreateEnum
CREATE TYPE "StudyType" AS ENUM ('CASE_REPORT', 'CASE_SERIES', 'RETROSPECTIVE_OBSERVATIONAL', 'PROSPECTIVE_OBSERVATIONAL', 'CLINICAL_TRIAL', 'META_ANALYSIS', 'OTHER');

-- CreateEnum
CREATE TYPE "ProjectStage" AS ENUM ('PLANNING', 'PROJECT_DRAFTING', 'CEP_SUBMISSION', 'AWAITING_APPROVAL', 'DATA_COLLECTION', 'STATISTICAL_ANALYSIS', 'WRITING', 'SUBMITTED', 'UNDER_REVIEW', 'PUBLISHED', 'CLOSED');

-- CreateEnum
CREATE TYPE "StepState" AS ENUM ('PENDING', 'IN_PROGRESS', 'DONE', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ProjectSituation" AS ENUM ('ACTIVE', 'SUSPENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ProjectRole" AS ENUM ('LEAD', 'ADVISOR', 'COLLABORATOR');

-- CreateEnum
CREATE TYPE "EthicsResult" AS ENUM ('SUBMITTED', 'PENDING_ISSUES', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ProductionKind" AS ENUM ('CONGRESS', 'PUBLICATION');

-- CreateEnum
CREATE TYPE "ProductionStatus" AS ENUM ('SUBMITTED', 'ACCEPTED', 'PRESENTED', 'PUBLISHED', 'REJECTED');

-- CreateEnum
CREATE TYPE "UpdateKind" AS ENUM ('EVENT', 'COMMENT');

-- CreateEnum
CREATE TYPE "RepositoryArea" AS ENUM ('LIBRARY', 'TEMPLATES');

-- CreateEnum
CREATE TYPE "DocumentStorage" AS ENUM ('FILE', 'LINK');

-- CreateTable
CREATE TABLE "project" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "studyType" "StudyType" NOT NULL,
    "studyTypeOther" TEXT,
    "program" TEXT NOT NULL DEFAULT 'Anestesiologia',
    "startDate" DATE NOT NULL,
    "dueDate" DATE,
    "situation" "ProjectSituation" NOT NULL DEFAULT 'ACTIVE',
    "currentStage" "ProjectStage" NOT NULL DEFAULT 'PLANNING',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_member" (
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ProjectRole" NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_member_pkey" PRIMARY KEY ("projectId","userId")
);

-- CreateTable
CREATE TABLE "project_step" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "stage" "ProjectStage" NOT NULL,
    "state" "StepState" NOT NULL DEFAULT 'PENDING',
    "plannedDate" DATE,
    "doneDate" DATE,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_step_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ethics_review" (
    "projectId" TEXT NOT NULL,
    "protocolNumber" TEXT,
    "submittedAt" DATE,
    "opinionAt" DATE,
    "result" "EthicsResult",
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ethics_review_pkey" PRIMARY KEY ("projectId")
);

-- CreateTable
CREATE TABLE "project_production" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" "ProductionKind" NOT NULL,
    "title" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "modality" TEXT,
    "status" "ProductionStatus" NOT NULL,
    "date" DATE,
    "url" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_production_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_update" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" "UpdateKind" NOT NULL,
    "authorId" TEXT,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_update_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "folder" (
    "id" TEXT NOT NULL,
    "area" "RepositoryArea" NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "folder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "folderId" TEXT,
    "projectId" TEXT,
    "productionId" TEXT,
    "ownerId" TEXT NOT NULL,
    "storage" "DocumentStorage" NOT NULL,
    "storageKey" TEXT,
    "fileName" TEXT,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "url" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "project_situation_currentStage_idx" ON "project"("situation", "currentStage");

-- CreateIndex
CREATE INDEX "project_dueDate_idx" ON "project"("dueDate");

-- CreateIndex
CREATE INDEX "project_member_userId_idx" ON "project_member"("userId");

-- CreateIndex
CREATE INDEX "project_step_plannedDate_idx" ON "project_step"("plannedDate");

-- CreateIndex
CREATE UNIQUE INDEX "project_step_projectId_stage_key" ON "project_step"("projectId", "stage");

-- CreateIndex
CREATE INDEX "project_production_projectId_idx" ON "project_production"("projectId");

-- CreateIndex
CREATE INDEX "project_production_date_idx" ON "project_production"("date");

-- CreateIndex
CREATE INDEX "project_update_projectId_createdAt_idx" ON "project_update"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "folder_area_parentId_idx" ON "folder"("area", "parentId");

-- CreateIndex
CREATE UNIQUE INDEX "folder_area_parentId_name_key" ON "folder"("area", "parentId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "document_storageKey_key" ON "document"("storageKey");

-- CreateIndex
CREATE INDEX "document_folderId_idx" ON "document"("folderId");

-- CreateIndex
CREATE INDEX "document_projectId_idx" ON "document"("projectId");

-- CreateIndex
CREATE INDEX "document_ownerId_idx" ON "document"("ownerId");

-- AddForeignKey
ALTER TABLE "project" ADD CONSTRAINT "project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_member" ADD CONSTRAINT "project_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_step" ADD CONSTRAINT "project_step_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ethics_review" ADD CONSTRAINT "ethics_review_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_production" ADD CONSTRAINT "project_production_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_production" ADD CONSTRAINT "project_production_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_update" ADD CONSTRAINT "project_update_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_update" ADD CONSTRAINT "project_update_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folder" ADD CONSTRAINT "folder_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "folder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folder" ADD CONSTRAINT "folder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document" ADD CONSTRAINT "document_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "folder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document" ADD CONSTRAINT "document_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document" ADD CONSTRAINT "document_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "project_production"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document" ADD CONSTRAINT "document_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Regras que o Prisma não expressa.

-- Exatamente um responsável por projeto.
CREATE UNIQUE INDEX "project_member_one_lead" ON "project_member" ("projectId") WHERE "role" = 'LEAD';

-- Nome de pasta único também na raiz (NULL conta como distinto no índice comum).
CREATE UNIQUE INDEX "folder_root_name" ON "folder" ("area", "name") WHERE "parentId" IS NULL;

-- Documento em uma pasta OU em um projeto, nunca nos dois; a produção exige projeto.
ALTER TABLE "document" ADD CONSTRAINT "document_one_parent" CHECK (("folderId" IS NULL) <> ("projectId" IS NULL));
ALTER TABLE "document" ADD CONSTRAINT "document_production_needs_project" CHECK ("productionId" IS NULL OR "projectId" IS NOT NULL);

-- Arquivo exige chave de armazenamento; link exige endereço.
ALTER TABLE "document" ADD CONSTRAINT "document_storage_fields" CHECK (
  ("storage" = 'FILE' AND "storageKey" IS NOT NULL AND "url" IS NULL) OR
  ("storage" = 'LINK' AND "url" IS NOT NULL AND "storageKey" IS NULL)
);

-- Prazo não pode ser anterior ao início.
ALTER TABLE "project" ADD CONSTRAINT "project_dates" CHECK ("dueDate" IS NULL OR "dueDate" >= "startDate");
