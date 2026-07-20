import { prisma } from "../db/client.js";
import type { BudgetTier } from "@prisma/client";
import {
  BUDGET_CATEGORIES,
  emptyBudgetTargets,
  emptyBudgetPlanMeta,
  tierLabelKey,
  type BudgetCategory,
  type BudgetPlanMeta,
  type BudgetTargets,
  productTypeToBudgetCategory,
} from "../constants/budget.js";
import { getMonthlySpending } from "./spending.js";
import { formatNaira } from "../utils/helpers.js";
import { t, type Language } from "../i18n/index.js";
import { memberDisplayName } from "./household.js";
import { budgetCategoryRow } from "../bot/card-ui.js";

const CATEGORY_EMOJI: Record<BudgetCategory, string> = {
  electricity: "⚡",
  airtime: "📱",
  data: "📶",
  education: "🎓",
};

function formatBudgetCategoryLine(lang: Language, category: BudgetCategory, row: {
  spentKobo: number;
  targetKobo: number;
  pctUsed: number;
}): string {
  const remainingKobo = Math.max(0, row.targetKobo - row.spentKobo);
  const line = budgetCategoryRow(
    CATEGORY_EMOJI[category],
    budgetCategoryLabel(lang, category),
    formatNaira(row.spentKobo),
    formatNaira(row.targetKobo),
    row.pctUsed,
    formatNaira(remainingKobo)
  );
  const alert = statusEmoji(row.pctUsed, true);
  return alert === "✅" ? line : `${line} ${alert}`;
}

function lagosMonthParts(reference = new Date()): { year: number; month: number; label: string } {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
  }).format(reference);
  const [yearStr, monthStr] = ymd.split("-");
  const label = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    month: "long",
    year: "numeric",
  }).format(reference);
  return { year: Number(yearStr), month: Number(monthStr), label };
}

function rowToTargets(row: {
  electricityKobo: number;
  airtimeKobo: number;
  dataKobo: number;
  educationKobo: number;
}): BudgetTargets {
  return {
    electricity: row.electricityKobo,
    airtime: row.airtimeKobo,
    data: row.dataKobo,
    education: row.educationKobo,
  };
}

export interface BudgetCategoryStatus {
  targetKobo: number;
  spentKobo: number;
  remainingKobo: number;
  pctUsed: number;
}

export interface BudgetStatus {
  monthLabel: string;
  hasBudget: boolean;
  tier: BudgetTier;
  monthlyIncomeKobo: number;
  needsKobo: number;
  wantsKobo: number;
  savingsKobo: number;
  targets: BudgetTargets;
  spent: BudgetTargets;
  totalTargetKobo: number;
  totalSpentKobo: number;
  categories: Record<BudgetCategory, BudgetCategoryStatus>;
}

export interface HouseholdMemberSpend {
  userId: string;
  label: string;
  totalKobo: number;
  electricityKobo: number;
  airtimeKobo: number;
  dataKobo: number;
  educationKobo: number;
}

export interface HouseholdBudgetStatus extends BudgetStatus {
  householdId: string;
  householdName: string;
  memberCount: number;
  members: HouseholdMemberSpend[];
}

function categorySpentFromMonthly(
  spending: Awaited<ReturnType<typeof getMonthlySpending>>,
  category: BudgetCategory
): number {
  switch (category) {
    case "electricity":
      return spending.electricity.totalKobo;
    case "airtime":
      return spending.airtime.totalKobo;
    case "data":
      return spending.data.totalKobo;
    case "education":
      return spending.education.totalKobo;
  }
}

function rowToMeta(row: {
  tier: BudgetTier;
  monthlyIncomeKobo: number;
  needsKobo: number;
  wantsKobo: number;
  savingsKobo: number;
}): BudgetPlanMeta {
  return {
    tier: row.tier,
    monthlyIncomeKobo: row.monthlyIncomeKobo,
    needsKobo: row.needsKobo,
    wantsKobo: row.wantsKobo,
    savingsKobo: row.savingsKobo,
  };
}

function budgetDataFields(meta: BudgetPlanMeta, targets: BudgetTargets) {
  return {
    tier: meta.tier,
    monthlyIncomeKobo: meta.monthlyIncomeKobo,
    needsKobo: meta.needsKobo,
    wantsKobo: meta.wantsKobo,
    savingsKobo: meta.savingsKobo,
    electricityKobo: targets.electricity,
    airtimeKobo: targets.airtime,
    dataKobo: targets.data,
    educationKobo: targets.education,
  };
}

export async function getMonthlyBudgetPlan(
  userId: string,
  reference = new Date()
): Promise<{ targets: BudgetTargets; meta: BudgetPlanMeta } | null> {
  const { year, month } = lagosMonthParts(reference);
  const row = await prisma.monthlyBudget.findUnique({
    where: { userId_year_month: { userId, year, month } },
  });
  if (!row) return null;
  return { targets: rowToTargets(row), meta: rowToMeta(row) };
}

export async function getMonthlyBudgetTargets(
  userId: string,
  reference = new Date()
): Promise<BudgetTargets | null> {
  const plan = await getMonthlyBudgetPlan(userId, reference);
  return plan?.targets ?? null;
}

export async function upsertMonthlyBudget(
  userId: string,
  targets: BudgetTargets,
  reference = new Date(),
  meta: BudgetPlanMeta = { tier: "CUSTOM", monthlyIncomeKobo: 0, needsKobo: 0, wantsKobo: 0, savingsKobo: 0 }
) {
  const { year, month } = lagosMonthParts(reference);
  const data = budgetDataFields(meta, targets);
  return prisma.monthlyBudget.upsert({
    where: { userId_year_month: { userId, year, month } },
    create: { userId, year, month, ...data },
    update: data,
  });
}

export async function buildBudgetTargetsFromLastMonth(userId: string): Promise<BudgetTargets> {
  const now = new Date();
  const lastMonth = new Date(now);
  lastMonth.setDate(1);
  lastMonth.setMonth(lastMonth.getMonth() - 1);

  const spending = await getMonthlySpending(userId, lastMonth);
  return {
    electricity: spending.electricity.totalKobo,
    airtime: spending.airtime.totalKobo,
    data: spending.data.totalKobo,
    education: spending.education.totalKobo,
  };
}

export async function getBudgetStatus(userId: string, reference = new Date()): Promise<BudgetStatus> {
  const { label } = lagosMonthParts(reference);
  const [plan, spending] = await Promise.all([
    getMonthlyBudgetPlan(userId, reference),
    getMonthlySpending(userId, reference),
  ]);

  const meta = plan?.meta ?? {
    tier: "CUSTOM" as BudgetTier,
    monthlyIncomeKobo: 0,
    needsKobo: 0,
    wantsKobo: 0,
    savingsKobo: 0,
  };
  const targets = plan?.targets ?? emptyBudgetTargets();
  const spent: BudgetTargets = {
    electricity: spending.electricity.totalKobo,
    airtime: spending.airtime.totalKobo,
    data: spending.data.totalKobo,
    education: spending.education.totalKobo,
  };

  const categories = {} as Record<BudgetCategory, BudgetCategoryStatus>;
  let totalTargetKobo = 0;
  let totalSpentKobo = 0;

  for (const category of BUDGET_CATEGORIES) {
    const targetKobo = targets[category];
    const spentKobo = spent[category];
    const remainingKobo = Math.max(0, targetKobo - spentKobo);
    const pctUsed = targetKobo > 0 ? Math.round((spentKobo / targetKobo) * 100) : 0;
    categories[category] = { targetKobo, spentKobo, remainingKobo, pctUsed };
    totalTargetKobo += targetKobo;
    totalSpentKobo += spentKobo;
  }

  const hasBudget =
    plan !== null &&
    (totalTargetKobo > 0 || meta.monthlyIncomeKobo > 0 || meta.savingsKobo > 0);

  return {
    monthLabel: label,
    hasBudget,
    tier: meta.tier,
    monthlyIncomeKobo: meta.monthlyIncomeKobo,
    needsKobo: meta.needsKobo,
    wantsKobo: meta.wantsKobo,
    savingsKobo: meta.savingsKobo,
    targets,
    spent,
    totalTargetKobo,
    totalSpentKobo,
    categories,
  };
}

function buildBudgetStatusFromParts(
  monthLabel: string,
  targets: BudgetTargets,
  spent: BudgetTargets,
  hasBudgetRow: boolean,
  meta: BudgetPlanMeta = emptyBudgetPlanMeta()
): BudgetStatus {
  const categories = {} as Record<BudgetCategory, BudgetCategoryStatus>;
  let totalTargetKobo = 0;
  let totalSpentKobo = 0;

  for (const category of BUDGET_CATEGORIES) {
    const targetKobo = targets[category];
    const spentKobo = spent[category];
    const remainingKobo = Math.max(0, targetKobo - spentKobo);
    const pctUsed = targetKobo > 0 ? Math.round((spentKobo / targetKobo) * 100) : 0;
    categories[category] = { targetKobo, spentKobo, remainingKobo, pctUsed };
    totalTargetKobo += targetKobo;
    totalSpentKobo += spentKobo;
  }

  return {
    monthLabel,
    hasBudget:
      hasBudgetRow &&
      (totalTargetKobo > 0 || meta.monthlyIncomeKobo > 0 || meta.savingsKobo > 0),
    tier: meta.tier,
    monthlyIncomeKobo: meta.monthlyIncomeKobo,
    needsKobo: meta.needsKobo,
    wantsKobo: meta.wantsKobo,
    savingsKobo: meta.savingsKobo,
    targets,
    spent,
    totalTargetKobo,
    totalSpentKobo,
    categories,
  };
}

export async function getHouseholdMonthlyBudgetTargets(
  householdId: string,
  reference = new Date()
): Promise<BudgetTargets | null> {
  const { year, month } = lagosMonthParts(reference);
  const row = await prisma.householdMonthlyBudget.findUnique({
    where: { householdId_year_month: { householdId, year, month } },
  });
  return row ? rowToTargets(row) : null;
}

export async function upsertHouseholdMonthlyBudget(
  householdId: string,
  targets: BudgetTargets,
  reference = new Date(),
  meta: BudgetPlanMeta = emptyBudgetPlanMeta()
) {
  const { year, month } = lagosMonthParts(reference);
  const data = budgetDataFields(meta, targets);
  return prisma.householdMonthlyBudget.upsert({
    where: { householdId_year_month: { householdId, year, month } },
    create: { householdId, year, month, ...data },
    update: data,
  });
}

export async function getHouseholdBudgetStatus(
  householdId: string,
  reference = new Date()
): Promise<HouseholdBudgetStatus> {
  const { label } = lagosMonthParts(reference);
  const household = await prisma.household.findUnique({
    where: { id: householdId },
    include: {
      members: { include: { user: true }, orderBy: { joinedAt: "asc" } },
    },
  });
  if (!household) {
    throw new Error("Household not found");
  }

  const { year, month } = lagosMonthParts(reference);
  const row = await prisma.householdMonthlyBudget.findUnique({
    where: { householdId_year_month: { householdId, year, month } },
  });

  const spent = emptyBudgetTargets();
  const members: HouseholdMemberSpend[] = [];

  for (const member of household.members) {
    const memberSpend = await getMonthlySpending(member.userId, reference);
    const memberTotals: HouseholdMemberSpend = {
      userId: member.userId,
      label: memberDisplayName(member.user.displayName, member.user.phone),
      totalKobo: memberSpend.grandTotalKobo,
      electricityKobo: memberSpend.electricity.totalKobo,
      airtimeKobo: memberSpend.airtime.totalKobo,
      dataKobo: memberSpend.data.totalKobo,
      educationKobo: memberSpend.education.totalKobo,
    };
    members.push(memberTotals);
    spent.electricity += memberTotals.electricityKobo;
    spent.airtime += memberTotals.airtimeKobo;
    spent.data += memberTotals.dataKobo;
    spent.education += memberTotals.educationKobo;
  }

  const targets = row ? rowToTargets(row) : emptyBudgetTargets();
  const meta = row ? rowToMeta(row) : emptyBudgetPlanMeta();
  const base = buildBudgetStatusFromParts(label, targets, spent, row !== null, meta);

  return {
    ...base,
    householdId,
    householdName: household.name,
    memberCount: household.members.length,
    members,
  };
}

function budgetCategoryLabel(lang: Language, category: BudgetCategory): string {
  switch (category) {
    case "electricity":
      return t(lang, "budgetCategoryElectricity");
    case "airtime":
      return t(lang, "budgetCategoryAirtime");
    case "data":
      return t(lang, "budgetCategoryData");
    case "education":
      return t(lang, "budgetCategoryEducation");
  }
}

function statusEmoji(pctUsed: number, hasTarget: boolean): string {
  if (!hasTarget) return "·";
  if (pctUsed >= 100) return "⚠️";
  if (pctUsed >= 80) return "🟡";
  return "✅";
}

export function formatBudgetSummaryText(lang: Language, status: BudgetStatus): string {
  if (!status.hasBudget && status.monthlyIncomeKobo <= 0) {
    return t(lang, "budgetNotSet", { month: status.monthLabel });
  }

  const envelopeTotal = status.needsKobo + status.wantsKobo + status.savingsKobo;
  if (status.monthlyIncomeKobo > 0 || envelopeTotal > 0) {
    const billLines = BUDGET_CATEGORIES.map((category) => {
      const row = status.categories[category];
      if (row.spentKobo <= 0 && row.targetKobo <= 0) return null;
      return t(lang, "budgetCategoryLineV2", {
        row: formatBudgetCategoryLine(lang, category, row),
      });
    }).filter(Boolean);

    const iwuloNote =
      billLines.length > 0
        ? `\n\n${t(lang, "budgetIwuloServicesHeader")}\n${billLines.join("\n")}`
        : `\n\n${t(lang, "budgetIwuloServicesHint")}`;

    return (
      formatBudgetTierBlock(lang, status) +
      iwuloNote +
      `\n\n${t(lang, "budgetLedgerHint")}`
    );
  }

  // Legacy bill-only budgets
  const lines = BUDGET_CATEGORIES.map((category) => {
    const row = status.categories[category];
    if (row.targetKobo <= 0) return null;
    return t(lang, "budgetCategoryLineV2", {
      row: formatBudgetCategoryLine(lang, category, row),
    });
  }).filter(Boolean);

  return t(lang, "budgetSummary", {
    month: status.monthLabel,
    lines: lines.join("\n"),
    totalSpent: formatNaira(status.totalSpentKobo),
    totalTarget: formatNaira(status.totalTargetKobo),
    remaining: formatNaira(Math.max(0, status.totalTargetKobo - status.totalSpentKobo)),
  });
}

export function formatBudgetTierBlock(lang: Language, status: BudgetStatus): string {
  return t(lang, "budgetTierSummary", {
    tier: t(lang, tierLabelKey(status.tier)),
    income: formatNaira(status.monthlyIncomeKobo),
    needs: formatNaira(status.needsKobo),
    wants: formatNaira(status.wantsKobo),
    savings: formatNaira(status.savingsKobo),
    billSpent: formatNaira(status.totalSpentKobo),
  });
}

export async function formatBudgetExpenseLogged(
  userId: string,
  productType: string | undefined,
  amountKobo: number,
  lang: Language
): Promise<string | null> {
  const category = productTypeToBudgetCategory(productType);
  if (!category || amountKobo <= 0) return null;

  const status = await getBudgetStatus(userId);
  if (!status.hasBudget) return null;

  const row = status.categories[category];
  if (row.targetKobo <= 0) return null;

  const remainingAfter = row.targetKobo - row.spentKobo - amountKobo;
  return t(lang, "budgetExpenseLogged", {
    amount: formatNaira(amountKobo),
    category: budgetCategoryLabel(lang, category),
    remaining:
      remainingAfter >= 0
        ? formatNaira(remainingAfter)
        : t(lang, "budgetExpenseOver", { over: formatNaira(Math.abs(remainingAfter)) }),
  });
}

const SALARY_DEPOSIT_THRESHOLD_KOBO = 20_000_000;

export async function notifySalarySavingsOnDeposit(
  userId: string,
  phone: string,
  amountKobo: number,
  lang: Language
): Promise<void> {
  if (amountKobo < SALARY_DEPOSIT_THRESHOLD_KOBO) return;

  const status = await getBudgetStatus(userId);
  if (status.tier !== "FLEX_502020" || status.savingsKobo <= 0) return;

  const sweepKobo = Math.min(status.savingsKobo, Math.round(amountKobo * 0.2));
  if (sweepKobo <= 0) return;

  const { sendText } = await import("./whatsapp.js");
  await sendText(
    phone,
    t(lang, "budgetSalarySavingsNotice", {
      amount: formatNaira(amountKobo),
      savings: formatNaira(sweepKobo),
    })
  );
}

export function formatBudgetConfirmText(lang: Language, status: BudgetStatus): string {
  const lines = BUDGET_CATEGORIES.map((category) => {
    const target = status.targets[category];
    if (target <= 0) return null;
    return t(lang, "budgetConfirmLine", {
      category: budgetCategoryLabel(lang, category),
      amount: formatNaira(target),
    });
  }).filter(Boolean);

  return t(lang, "budgetConfirmSummary", {
    month: status.monthLabel,
    lines: lines.join("\n"),
    total: formatNaira(status.totalTargetKobo),
  });
}

export async function formatBudgetOrderHint(
  userId: string,
  productType: string | undefined,
  amountKobo: number,
  lang: Language
): Promise<string | null> {
  const category = productTypeToBudgetCategory(productType);
  if (!category || amountKobo <= 0) return null;

  const { getUserHouseholdMembership } = await import("./household.js");
  const membership = await getUserHouseholdMembership(userId);
  if (membership) {
    const householdStatus = await getHouseholdBudgetStatus(membership.householdId);
    if (householdStatus.hasBudget) {
      const row = householdStatus.categories[category];
      if (row.targetKobo > 0) {
        const afterKobo = row.spentKobo + amountKobo;
        const remainingAfter = row.targetKobo - afterKobo;
        if (remainingAfter >= 0) {
          return t(lang, "householdOrderHintOk", {
            category: budgetCategoryLabel(lang, category),
            spent: formatNaira(row.spentKobo),
            target: formatNaira(row.targetKobo),
            remaining: formatNaira(remainingAfter),
          });
        }
        return t(lang, "householdOrderHintOver", {
          category: budgetCategoryLabel(lang, category),
          spent: formatNaira(row.spentKobo),
          target: formatNaira(row.targetKobo),
          over: formatNaira(Math.abs(remainingAfter)),
        });
      }
    }
  }

  const status = await getBudgetStatus(userId);
  if (!status.hasBudget) return null;

  const row = status.categories[category];
  if (row.targetKobo <= 0) return null;

  const afterKobo = row.spentKobo + amountKobo;
  const remainingAfter = row.targetKobo - afterKobo;

  if (remainingAfter >= 0) {
    return t(lang, "budgetOrderHintOk", {
      category: budgetCategoryLabel(lang, category),
      spent: formatNaira(row.spentKobo),
      target: formatNaira(row.targetKobo),
      remaining: formatNaira(remainingAfter),
    });
  }

  return t(lang, "budgetOrderHintOver", {
    category: budgetCategoryLabel(lang, category),
    spent: formatNaira(row.spentKobo),
    target: formatNaira(row.targetKobo),
    over: formatNaira(Math.abs(remainingAfter)),
  });
}

export function formatHouseholdBudgetSummaryText(
  lang: Language,
  status: HouseholdBudgetStatus
): string {
  if (!status.hasBudget) {
    return t(lang, "householdBudgetNotSet", {
      name: status.householdName,
      month: status.monthLabel,
      members: String(status.memberCount),
    });
  }

  const categoryLines = BUDGET_CATEGORIES.map((category) => {
    const row = status.categories[category];
    if (row.targetKobo <= 0) return null;
    return t(lang, "budgetCategoryLineV2", {
      row: formatBudgetCategoryLine(lang, category, row),
    });
  }).filter(Boolean);

  const memberLines = status.members
    .filter((m) => m.totalKobo > 0)
    .map((m) =>
      t(lang, "householdMemberSpendLine", {
        name: m.label,
        total: formatNaira(m.totalKobo),
      })
    )
    .join("\n");

  return t(lang, "householdBudgetSummary", {
    name: status.householdName,
    month: status.monthLabel,
    members: String(status.memberCount),
    lines: categoryLines.join("\n"),
    memberLines: memberLines || t(lang, "householdNoMemberSpend"),
    totalSpent: formatNaira(status.totalSpentKobo),
    totalTarget: formatNaira(status.totalTargetKobo),
    remaining: formatNaira(Math.max(0, status.totalTargetKobo - status.totalSpentKobo)),
  });
}

export function formatWeeklyBudgetReminderText(lang: Language, status: BudgetStatus): string {
  if (!status.hasBudget) {
    return t(lang, "budgetWeeklyNoBudget");
  }

  const alerts = BUDGET_CATEGORIES.map((category) => {
    const row = status.categories[category];
    if (row.targetKobo <= 0) return null;
    if (row.pctUsed >= 100) {
      return t(lang, "budgetWeeklyOverLine", {
        category: budgetCategoryLabel(lang, category),
        spent: formatNaira(row.spentKobo),
        target: formatNaira(row.targetKobo),
      });
    }
    if (row.pctUsed >= 80) {
      return t(lang, "budgetWeeklyWarnLine", {
        category: budgetCategoryLabel(lang, category),
        remaining: formatNaira(row.remainingKobo),
      });
    }
    return null;
  }).filter(Boolean);

  const alertBlock = alerts.length > 0 ? alerts.join("\n") : t(lang, "budgetWeeklyOnTrack");

  return t(lang, "budgetWeeklyReminder", {
    month: status.monthLabel,
    spent: formatNaira(status.totalSpentKobo),
    target: formatNaira(status.totalTargetKobo),
    remaining: formatNaira(Math.max(0, status.totalTargetKobo - status.totalSpentKobo)),
    alerts: alertBlock,
  });
}
