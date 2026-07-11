export const BUDGET_CATEGORIES = ["electricity", "airtime", "data", "education"] as const;

export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export type BudgetTargets = Record<BudgetCategory, number>;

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
