import { TransactionStatus, TransactionType } from "@prisma/client";
import { prisma } from "../db/client.js";

const UTILITY_TYPES = [
  TransactionType.ELECTRICITY,
  TransactionType.AIRTIME,
  TransactionType.DATA,
  TransactionType.EDUCATION,
] as const;

export interface CategorySpend {
  count: number;
  totalKobo: number;
}

export interface MonthlySpending {
  monthLabel: string;
  electricity: CategorySpend;
  airtime: CategorySpend;
  data: CategorySpend;
  education: CategorySpend;
  grandTotalKobo: number;
  totalCount: number;
}

function lagosMonthRange(reference = new Date()): { start: Date; end: Date; label: string } {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
  }).format(reference);
  const [yearStr, monthStr] = ymd.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const start = new Date(`${yearStr}-${monthStr}-01T00:00:00+01:00`);
  const endMonth = month === 12 ? 1 : month + 1;
  const endYear = month === 12 ? year + 1 : year;
  const end = new Date(
    `${endYear}-${String(endMonth).padStart(2, "0")}-01T00:00:00+01:00`
  );
  const label = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    month: "long",
    year: "numeric",
  }).format(reference);
  return { start, end, label };
}

function emptyCategory(): CategorySpend {
  return { count: 0, totalKobo: 0 };
}

export async function getMonthlySpending(
  userId: string,
  reference = new Date()
): Promise<MonthlySpending> {
  const { start, end, label } = lagosMonthRange(reference);

  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      status: TransactionStatus.COMPLETED,
      type: { in: [...UTILITY_TYPES] },
      createdAt: { gte: start, lt: end },
    },
  });

  const result: MonthlySpending = {
    monthLabel: label,
    electricity: emptyCategory(),
    airtime: emptyCategory(),
    data: emptyCategory(),
    education: emptyCategory(),
    grandTotalKobo: 0,
    totalCount: 0,
  };

  for (const tx of transactions) {
    const bucket =
      tx.type === TransactionType.ELECTRICITY
        ? result.electricity
        : tx.type === TransactionType.AIRTIME
          ? result.airtime
          : tx.type === TransactionType.EDUCATION
            ? result.education
            : result.data;
    bucket.count += 1;
    bucket.totalKobo += tx.amountKobo;
    result.grandTotalKobo += tx.amountKobo;
    result.totalCount += 1;
  }

  return result;
}

export async function getLastMonthSpending(userId: string): Promise<number> {
  const now = new Date();
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  const { start, end } = lagosMonthRange(lastMonth);
  const agg = await prisma.transaction.aggregate({
    where: {
      userId,
      status: TransactionStatus.COMPLETED,
      type: { in: [...UTILITY_TYPES] },
      createdAt: { gte: start, lt: end },
    },
    _sum: { amountKobo: true },
  });
  return agg._sum.amountKobo ?? 0;
}
