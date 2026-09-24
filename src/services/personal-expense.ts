import { HouseholdExpenseStatus } from "@prisma/client";
import { prisma } from "../db/client.js";

export async function createPersonalExpenseDraft(input: {
  userId: string;
  amountKobo: number;
  category: string;
  merchant?: string | null;
  note?: string | null;
  sourceText?: string | null;
  sourceMsgId?: string | null;
}) {
  if (input.sourceMsgId) {
    const existing = await prisma.personalExpense.findFirst({
      where: { userId: input.userId, sourceMsgId: input.sourceMsgId },
    });
    if (existing) return existing;
  }

  return prisma.personalExpense.create({
    data: {
      userId: input.userId,
      amountKobo: input.amountKobo,
      category: input.category,
      merchant: input.merchant ?? null,
      note: input.note ?? null,
      sourceText: input.sourceText ?? null,
      sourceMsgId: input.sourceMsgId ?? null,
      status: HouseholdExpenseStatus.DRAFT,
    },
  });
}

export async function getPersonalExpense(id: string) {
  return prisma.personalExpense.findUnique({ where: { id } });
}

export async function confirmPersonalExpense(id: string) {
  const existing = await getPersonalExpense(id);
  if (!existing) return null;
  if (existing.status === HouseholdExpenseStatus.CONFIRMED) return existing;
  return prisma.personalExpense.update({
    where: { id },
    data: { status: HouseholdExpenseStatus.CONFIRMED },
  });
}

export async function ignorePersonalExpense(id: string) {
  const existing = await getPersonalExpense(id);
  if (!existing) return null;
  return prisma.personalExpense.update({
    where: { id },
    data: { status: HouseholdExpenseStatus.IGNORED },
  });
}

export async function updatePersonalExpense(
  id: string,
  patch: { amountKobo?: number; category?: string }
) {
  const existing = await getPersonalExpense(id);
  if (!existing || existing.status !== HouseholdExpenseStatus.DRAFT) return existing;
  return prisma.personalExpense.update({
    where: { id },
    data: {
      amountKobo: patch.amountKobo ?? existing.amountKobo,
      category: patch.category ?? existing.category,
    },
  });
}

function lagosDateParts(now: Date): { year: number; month: number; day: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const weekdayMap: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
  };
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    weekday: weekdayMap[map.weekday] ?? 0,
  };
}

function lagosMidnightUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, -1, 0, 0, 0));
}

export function personalExpensePeriod(
  period: "week" | "month",
  now = new Date()
): { start: Date; end: Date; label: string } {
  const p = lagosDateParts(now);
  if (period === "month") {
    const start = lagosMidnightUtc(p.year, p.month, 1);
    const nextMonth = p.month === 12
      ? lagosMidnightUtc(p.year + 1, 1, 1)
      : lagosMidnightUtc(p.year, p.month + 1, 1);
    return { start, end: nextMonth, label: "This month" };
  }

  const daysFromMonday = (p.weekday + 6) % 7;
  const localAnchor = new Date(Date.UTC(p.year, p.month - 1, p.day));
  localAnchor.setUTCDate(localAnchor.getUTCDate() - daysFromMonday);
  const y = localAnchor.getUTCFullYear();
  const m = localAnchor.getUTCMonth() + 1;
  const d = localAnchor.getUTCDate();
  const start = lagosMidnightUtc(y, m, d);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 7);
  return { start, end, label: "This week" };
}

export async function getPersonalExpenseBreakdown(
  userId: string,
  period: "week" | "month",
  now = new Date()
) {
  const bounds = personalExpensePeriod(period, now);
  const [personalRows, membership] = await Promise.all([
    prisma.personalExpense.findMany({
      where: {
        userId,
        status: HouseholdExpenseStatus.CONFIRMED,
        occurredAt: { gte: bounds.start, lt: bounds.end },
      },
      orderBy: { occurredAt: "desc" },
    }),
    prisma.householdMember.findUnique({
      where: { userId },
      select: { householdId: true },
    }),
  ]);

  const householdRows = membership
    ? await prisma.householdExpense.findMany({
        where: {
          householdId: membership.householdId,
          payerId: userId,
          status: HouseholdExpenseStatus.CONFIRMED,
          occurredAt: { gte: bounds.start, lt: bounds.end },
        },
        orderBy: { occurredAt: "desc" },
      })
    : [];

  const rows = [...personalRows, ...householdRows];
  const byCategory = new Map<string, number>();
  let totalKobo = 0;
  for (const row of rows) {
    totalKobo += row.amountKobo;
    byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amountKobo);
  }

  return {
    ...bounds,
    totalKobo,
    count: rows.length,
    byCategory: Array.from(byCategory.entries())
      .map(([category, amountKobo]) => ({ category, amountKobo }))
      .sort((a, b) => b.amountKobo - a.amountKobo),
  };
}
