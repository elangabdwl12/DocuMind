-- Dua ekstensi PostgreSQL: vector untuk pencarian makna, pg_trgm untuk pencarian kata.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- AlterTable
ALTER TABLE "Chunk" ADD COLUMN     "embedding" vector(768);

-- CreateTable
CREATE TABLE "AiConnection" (
    "workspaceId" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "hint" TEXT NOT NULL,
    "error" TEXT,
    "errorAt" TIMESTAMP(3),
    "connectedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiConnection_pkey" PRIMARY KEY ("workspaceId")
);

-- CreateIndex
CREATE INDEX "Chunk_text_idx" ON "Chunk" USING GIN ("text" gin_trgm_ops);

-- AddForeignKey
ALTER TABLE "AiConnection" ADD CONSTRAINT "AiConnection_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiConnection" ADD CONSTRAINT "AiConnection_connectedById_fkey" FOREIGN KEY ("connectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
