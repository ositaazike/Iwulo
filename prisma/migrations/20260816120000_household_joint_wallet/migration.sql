-- AlterEnum
ALTER TYPE "TransactionType" ADD VALUE 'HOUSEHOLD_CONTRIBUTE';

-- AlterTable
ALTER TABLE "Household" ADD COLUMN "walletBalanceKobo" INTEGER NOT NULL DEFAULT 0;
