import { TransactionStatus, TransactionType } from "@prisma/client";
import { prisma } from "../db/client.js";
import { firstNameFromProfile } from "../utils/greeting.js";
import { generateReference } from "../utils/helpers.js";
import { HouseholdError, getUserHouseholdMembership } from "./household.js";

function lagosYearMonth(now = new Date()): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value ?? now.getFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? now.getMonth() + 1);
  return { year, month };
}

export async function addHouseholdContribution(params: {
  userId: string;
  amountKobo: number;
  note?: string | null;
}) {
  if (!Number.isFinite(params.amountKobo) || params.amountKobo < 100_00) {
    throw new HouseholdError("Contribution must be at least ₦100", "AMOUNT_INVALID");
  }

  const membership = await getUserHouseholdMembership(params.userId);
  if (!membership) {
    throw new HouseholdError("Not in a household", "NOT_IN_HOUSEHOLD");
  }

  const { year, month } = lagosYearMonth();

  return prisma.$transaction(async (tx) => {
    const deducted = await tx.user.updateMany({
      where: { id: params.userId, walletBalanceKobo: { gte: params.amountKobo } },
      data: { walletBalanceKobo: { decrement: params.amountKobo } },
    });
    if (deducted.count === 0) {
      throw new HouseholdError("Insufficient personal wallet", "INSUFFICIENT_WALLET");
    }

    const household = await tx.household.update({
      where: { id: membership.householdId },
      data: { walletBalanceKobo: { increment: params.amountKobo } },
    });

    const contribution = await tx.householdContribution.create({
      data: {
        householdId: membership.householdId,
        contributorId: params.userId,
        amountKobo: params.amountKobo,
        year,
        month,
        note: params.note?.slice(0, 120) ?? null,
      },
      include: {
        contributor: {
          select: { id: true, displayName: true, kycFirstName: true, phone: true },
        },
      },
    });

    const total = await tx.householdContribution.aggregate({
      where: { householdId: membership.householdId, year, month },
      _sum: { amountKobo: true },
    });
    const incomeKobo = total._sum.amountKobo ?? 0;

    await tx.householdMonthlyBudget.upsert({
      where: {
        householdId_year_month: {
          householdId: membership.householdId,
          year,
          month,
        },
      },
      create: {
        householdId: membership.householdId,
        year,
        month,
        monthlyIncomeKobo: incomeKobo,
      },
      update: {
        monthlyIncomeKobo: incomeKobo,
      },
    });

    await tx.transaction.create({
      data: {
        userId: params.userId,
        reference: generateReference("HC"),
        type: TransactionType.HOUSEHOLD_CONTRIBUTE,
        status: TransactionStatus.COMPLETED,
        amountKobo: params.amountKobo,
        metadata: {
          householdId: membership.householdId,
          householdName: membership.household.name,
        },
      },
    });

    return {
      contribution,
      incomeKobo,
      year,
      month,
      householdName: membership.household.name,
      walletBalanceKobo: household.walletBalanceKobo,
    };
  });
}

export async function listMonthContributions(householdId: string, now = new Date()) {
  const { year, month } = lagosYearMonth(now);
  const rows = await prisma.householdContribution.findMany({
    where: { householdId, year, month },
    orderBy: { createdAt: "desc" },
    include: {
      contributor: {
        select: { id: true, displayName: true, kycFirstName: true, phone: true },
      },
    },
  });
  return { year, month, rows };
}

export function contributorLabel(user: {
  displayName?: string | null;
  kycFirstName?: string | null;
  phone?: string | null;
}): string {
  return (
    firstNameFromProfile(user.displayName) ??
    user.kycFirstName?.trim() ??
    user.phone?.slice(-4) ??
    "Member"
  );
}
