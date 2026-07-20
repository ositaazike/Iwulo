-- CreateEnum
CREATE TYPE "HouseholdExpenseVisibility" AS ENUM ('SHARED', 'PRIVATE');
CREATE TYPE "HouseholdExpenseSource" AS ENUM ('FORWARDED', 'MANUAL', 'TXN_LINKED');
CREATE TYPE "HouseholdExpenseStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'IGNORED');

-- AlterEnum
ALTER TYPE "ConversationState" ADD VALUE 'HOUSEHOLD_EXPENSE_REVIEW';
ALTER TYPE "ConversationState" ADD VALUE 'HOUSEHOLD_EXPENSE_EDIT_AMOUNT';
ALTER TYPE "ConversationState" ADD VALUE 'HOUSEHOLD_EXPENSE_EDIT_CATEGORY';

-- CreateTable
CREATE TABLE "HouseholdExpense" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "payerId" TEXT NOT NULL,
    "amountKobo" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "merchant" TEXT,
    "note" TEXT,
    "visibility" "HouseholdExpenseVisibility" NOT NULL DEFAULT 'SHARED',
    "source" "HouseholdExpenseSource" NOT NULL DEFAULT 'FORWARDED',
    "status" "HouseholdExpenseStatus" NOT NULL DEFAULT 'DRAFT',
    "sourceText" TEXT,
    "sourceMsgId" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HouseholdExpense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HouseholdExpense_householdId_occurredAt_idx" ON "HouseholdExpense"("householdId", "occurredAt");
CREATE INDEX "HouseholdExpense_payerId_idx" ON "HouseholdExpense"("payerId");
CREATE INDEX "HouseholdExpense_status_idx" ON "HouseholdExpense"("status");

-- AddForeignKey
ALTER TABLE "HouseholdExpense" ADD CONSTRAINT "HouseholdExpense_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdExpense" ADD CONSTRAINT "HouseholdExpense_payerId_fkey" FOREIGN KEY ("payerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
