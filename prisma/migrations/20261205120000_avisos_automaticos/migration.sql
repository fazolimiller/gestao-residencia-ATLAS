-- CreateTable
CREATE TABLE "automatic_announcement" (
    "kind" "FormKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "buttonLabel" TEXT NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automatic_announcement_pkey" PRIMARY KEY ("kind")
);

-- AddForeignKey
ALTER TABLE "automatic_announcement" ADD CONSTRAINT "automatic_announcement_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

