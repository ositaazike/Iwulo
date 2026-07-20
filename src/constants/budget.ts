import type { BudgetTier } from "@prisma/client";

export const BUDGET_CATEGORIES = ["electricity", "airtime", "data", "education"] as const;

export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export type BudgetTargets = Record<BudgetCategory, number>;

/** Life envelopes — not limited to iwulo bill products. */
export const BUDGET_ENVELOPES = ["needs", "wants", "savings"] as const;

export type BudgetEnvelope = (typeof BUDGET_ENVELOPES)[number];

/** Typical Nigerian household income presets (kobo). */
export const INCOME_PRESETS_KOBO = [7_000_000, 15_000_000, 33_900_000, 50_000_000] as const;

export const INCOME_PRESET_LABELS = ["₦70,000", "₦150,000", "₦339,000", "₦500,000"] as const;

export const BUDGET_INCOME_PREFIX = "budget_income_";

export interface BudgetPlanMeta {
  tier: BudgetTier;
  monthlyIncomeKobo: number;
  needsKobo: number;
  wantsKobo: number;
  savingsKobo: number;
}

export function emptyBudgetPlanMeta(tier: BudgetTier = "CUSTOM"): BudgetPlanMeta {
  return {
    tier,
    monthlyIncomeKobo: 0,
    needsKobo: 0,
    wantsKobo: 0,
    savingsKobo: 0,
  };
}

export function emptyBudgetTargets(): BudgetTargets {
  return {
    electricity: 0,
    airtime: 0,
    data: 0,
    education: 0,
  };
}

export function productTypeToBudgetCategory(productType?: string): BudgetCategory | null {
  if (
    productType === "electricity" ||
    productType === "airtime" ||
    productType === "data" ||
    productType === "education"
  ) {
    return productType;
  }
  return null;
}

/** Easy tier: 50% needs, 30% wants, 20% savings (pay-yourself-first). */
export function splitIncome502020(incomeKobo: number): Pick<BudgetPlanMeta, "needsKobo" | "wantsKobo" | "savingsKobo"> {
  return {
    needsKobo: Math.round(incomeKobo * 0.5),
    wantsKobo: Math.round(incomeKobo * 0.3),
    savingsKobo: Math.round(incomeKobo * 0.2),
  };
}

/**
 * Optional soft split of the needs envelope into iwulo bill product
 * targets. Kept for analytics / use-last-month — never required in setup.
 */
export function suggestBillTargetsFromNeeds(needsKobo: number): BudgetTargets {
  const bills = Math.round(needsKobo * 0.6);
  return {
    electricity: Math.round(bills * 0.35),
    airtime: Math.round(bills * 0.2),
    data: Math.round(bills * 0.25),
    education: Math.round(bills * 0.2),
  };
}

export function sumBudgetTargets(targets: BudgetTargets): number {
  return BUDGET_CATEGORIES.reduce((sum, key) => sum + targets[key], 0);
}

export function tierLabelKey(tier: BudgetTier): "budgetTierCustom" | "budgetTierFlex" | "budgetTierZero" {
  switch (tier) {
    case "FLEX_502020":
      return "budgetTierFlex";
    case "ZERO_BASED":
      return "budgetTierZero";
    default:
      return "budgetTierCustom";
  }
}
