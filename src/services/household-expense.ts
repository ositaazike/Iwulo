import {
  HouseholdExpenseSource,
  HouseholdExpenseStatus,
  HouseholdExpenseVisibility,
  type HouseholdExpense,
} from "@prisma/client";
import { prisma } from "../db/client.js";

export interface CreateExpenseDraftInput {
  householdId: string;
  payerId: string;
  amountKobo: number;
  category: string;
  merchant?: string | null;
  note?: string | null;
  source?: HouseholdExpenseSource;
  visibility?: HouseholdExpenseVisibility;
  sourceText?: string | null;
  sourceMsgId?: string | null;
}

export async function linkCompletedTxnToHouseholdLedger(params: {
  userId: string;
  transactionId: string;
  reference: string;
  amountKobo: number;
  category: string;
}): Promise<string | null> {
  const membership = await prisma.householdMember.findUnique({
    where: { userId: params.userId },
    select: { householdId: true },
  });
  if (!membership) return null;

  const sourceMsgId = `txn:${params.transactionId}`;
  const existing = await prisma.householdExpense.findFirst({
    where: { sourceMsgId },
    select: { id: true },
  });
  if (existing) return existing.id;

  const expense = await prisma.householdExpense.create({
    data: {
      householdId: membership.householdId,
      payerId: params.userId,
      amountKobo: params.amountKobo,
      category: params.category,
      merchant: "iwulo",
      note: params.reference,
      source: HouseholdExpenseSource.TXN_LINKED,
      status: HouseholdExpenseStatus.CONFIRMED,
      visibility: HouseholdExpenseVisibility.SHARED,
      sourceMsgId,
      sourceText: `iwulo ${params.category} ${params.reference}`,
    },
  });

  try {
    const payer = await prisma.user.findUnique({ where: { id: params.userId } });
    if (payer) {
      const { notifyHouseholdPartners } = await import("../bot/household-expense-router.js");
      await notifyHouseholdPartners(payer, expense.id, { verb: "paid" });
    }
  } catch (err) {
    console.warn("TXN_LINKED partner notify failed:", err);
  }

  return expense.id;
}

export async function createExpenseDraft(
  input: CreateExpenseDraftInput
): Promise<HouseholdExpense> {
  return prisma.householdExpense.create({
    data: {
      householdId: input.householdId,
      payerId: input.payerId,
      amountKobo: input.amountKobo,
      category: input.category,
      merchant: input.merchant ?? null,
      note: input.note ?? null,
      source: input.source ?? HouseholdExpenseSource.FORWARDED,
      visibility: input.visibility ?? HouseholdExpenseVisibility.SHARED,
      status: HouseholdExpenseStatus.DRAFT,
      sourceText: input.sourceText ?? null,
      sourceMsgId: input.sourceMsgId ?? null,
    },
  });
}

export interface UpdateExpenseDraftInput {
  amountKobo?: number;
  category?: string;
  merchant?: string | null;
  note?: string | null;
  visibility?: HouseholdExpenseVisibility;
}

export async function updateExpenseDraft(
  id: string,
  patch: UpdateExpenseDraftInput
): Promise<HouseholdExpense | null> {
  const existing = await prisma.householdExpense.findUnique({ where: { id } });
  if (!existing || existing.status !== HouseholdExpenseStatus.DRAFT) return existing;
  return prisma.householdExpense.update({
    where: { id },
    data: {
      amountKobo: patch.amountKobo ?? existing.amountKobo,
      category: patch.category ?? existing.category,
      merchant: patch.merchant === undefined ? existing.merchant : patch.merchant,
      note: patch.note === undefined ? existing.note : patch.note,
      visibility: patch.visibility ?? existing.visibility,
    },
  });
}

export async function confirmExpense(id: string): Promise<HouseholdExpense | null> {
  const existing = await prisma.householdExpense.findUnique({ where: { id } });
  if (!existing) return null;
  if (existing.status === HouseholdExpenseStatus.CONFIRMED) return existing;
  return prisma.householdExpense.update({
    where: { id },
    data: { status: HouseholdExpenseStatus.CONFIRMED },
  });
}

export async function ignoreExpense(id: string): Promise<HouseholdExpense | null> {
  const existing = await prisma.householdExpense.findUnique({ where: { id } });
  if (!existing) return null;
  return prisma.householdExpense.update({
    where: { id },
    data: { status: HouseholdExpenseStatus.IGNORED },
  });
}

export async function toggleExpenseVisibility(
  id: string
): Promise<HouseholdExpense | null> {
  const existing = await prisma.householdExpense.findUnique({ where: { id } });
  if (!existing) return null;
  const next =
    existing.visibility === HouseholdExpenseVisibility.SHARED
      ? HouseholdExpenseVisibility.PRIVATE
      : HouseholdExpenseVisibility.SHARED;
  return prisma.householdExpense.update({
    where: { id },
    data: { visibility: next },
  });
}

export interface LedgerEntry {
  id: string;
  amountKobo: number;
  category: string;
  merchant: string | null;
  visibility: HouseholdExpenseVisibility;
  occurredAt: Date;
  payerId: string;
  payerName: string | null;
}

/**
 * Return the most recent confirmed expenses in a household that `viewerId`
 * is allowed to see. `PRIVATE` expenses are visible only to their payer.
 */
export async function listRecentExpenses(
  householdId: string,
  viewerId: string,
  limit = 10
): Promise<LedgerEntry[]> {
  const rows = await prisma.householdExpense.findMany({
    where: {
      householdId,
      status: HouseholdExpenseStatus.CONFIRMED,
      OR: [
        { visibility: HouseholdExpenseVisibility.SHARED },
        { visibility: HouseholdExpenseVisibility.PRIVATE, payerId: viewerId },
      ],
    },
    orderBy: { occurredAt: "desc" },
    take: limit,
    include: {
      payer: {
        select: { id: true, displayName: true, kycFirstName: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    amountKobo: row.amountKobo,
    category: row.category,
    merchant: row.merchant,
    visibility: row.visibility,
    occurredAt: row.occurredAt,
    payerId: row.payerId,
    payerName: row.payer.displayName ?? row.payer.kycFirstName ?? null,
  }));
}

export interface MonthSummary {
  year: number;
  month: number;
  totalKobo: number;
  sharedKobo: number;
  privateKobo: number;
  byCategory: Array<{ category: string; totalKobo: number }>;
}

/**
 * Aggregate the current calendar month for a household. Only confirmed
 * expenses are counted; private expenses are included in the caller's
 * personal total but not in the shared total.
 */
export async function summarizeMonth(
  householdId: string,
  viewerId: string,
  now: Date = new Date()
): Promise<MonthSummary> {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 1);

  const rows = await prisma.householdExpense.findMany({
    where: {
      householdId,
      status: HouseholdExpenseStatus.CONFIRMED,
      occurredAt: { gte: start, lt: end },
      OR: [
        { visibility: HouseholdExpenseVisibility.SHARED },
        { visibility: HouseholdExpenseVisibility.PRIVATE, payerId: viewerId },
      ],
    },
  });

  let sharedKobo = 0;
  let privateKobo = 0;
  const byCategoryMap = new Map<string, number>();
  for (const row of rows) {
    if (row.visibility === HouseholdExpenseVisibility.SHARED) sharedKobo += row.amountKobo;
    else privateKobo += row.amountKobo;
    byCategoryMap.set(
      row.category,
      (byCategoryMap.get(row.category) ?? 0) + row.amountKobo
    );
  }

  const byCategory = Array.from(byCategoryMap.entries())
    .map(([category, totalKobo]) => ({ category, totalKobo }))
    .sort((a, b) => b.totalKobo - a.totalKobo);

  return {
    year,
    month,
    totalKobo: sharedKobo + privateKobo,
    sharedKobo,
    privateKobo,
    byCategory,
  };
}

export async function getExpenseWithHousehold(id: string) {
  return prisma.householdExpense.findUnique({
    where: { id },
    include: {
      household: { include: { members: { include: { user: true } } } },
      payer: true,
    },
  });
}
