-- CreateTable
CREATE TABLE "AiRequest" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "rawPrompt" TEXT NOT NULL,
    "parsedResult" JSONB,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "errorMsg" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiRequest_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "AiRequest" ADD CONSTRAINT "AiRequest_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

