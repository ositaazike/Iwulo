-- AlterEnum
ALTER TYPE "ConversationState" ADD VALUE 'HOUSEHOLD_CONTRIBUTE_AMOUNT';
ALTER TYPE "ConversationState" ADD VALUE 'HOUSEHOLD_BILL_LABEL';
ALTER TYPE "ConversationState" ADD VALUE 'HOUSEHOLD_BILL_DUE_DAY';
ALTER TYPE "ConversationState" ADD VALUE 'HOUSEHOLD_BILL_ASSIGN';

-- CreateTable
CREATE TABLE "HouseholdContribution" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "contributorId" TEXT NOT NULL,
    "amountKobo" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HouseholdContribution_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HouseholdBill" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'electricity',
    "assigneeId" TEXT,
    "dueDay" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastRemindedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HouseholdBill_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HouseholdContribution_householdId_year_month_idx" ON "HouseholdContribution"("householdId", "year", "month");
CREATE INDEX "HouseholdContribution_contributorId_idx" ON "HouseholdContribution"("contributorId");
CREATE INDEX "HouseholdBill_householdId_active_idx" ON "HouseholdBill"("householdId", "active");
CREATE INDEX "HouseholdBill_assigneeId_idx" ON "HouseholdBill"("assigneeId");
CREATE INDEX "HouseholdBill_dueDay_idx" ON "HouseholdBill"("dueDay");

-- AddForeignKey
ALTER TABLE "HouseholdContribution" ADD CONSTRAINT "HouseholdContribution_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdContribution" ADD CONSTRAINT "HouseholdContribution_contributorId_fkey" FOREIGN KEY ("contributorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdBill" ADD CONSTRAINT "HouseholdBill_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdBill" ADD CONSTRAINT "HouseholdBill_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
