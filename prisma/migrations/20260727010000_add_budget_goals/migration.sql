-- AlterTable
ALTER TABLE "MonthlyBudget" ADD COLUMN "goalType" TEXT,
ADD COLUMN "goalLabel" TEXT,
ADD COLUMN "goalTargetKobo" INTEGER;

-- AlterTable
ALTER TABLE "HouseholdMonthlyBudget" ADD COLUMN "goalType" TEXT,
ADD COLUMN "goalLabel" TEXT,
ADD COLUMN "goalTargetKobo" INTEGER;
