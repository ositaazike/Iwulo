import type { User } from "@prisma/client";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { getMonthlySpending } from "./spending.js";
import {
  formatBudgetTierBlock,
  getBudgetStatus,
  getHouseholdBudgetStatus,
  getHouseholdEnvelopeSpend,
} from "./budget.js";
import { getUserHouseholdMembership } from "./household.js";
import { prisma } from "../db/client.js";
import { HouseholdExpenseStatus } from "@prisma/client";
import { sendButtons } from "./whatsapp.js";
import { MENU_ACTIONS } from "../bot/states.js";
import { emptyEnvelopeSpend, type EnvelopeSpend } from "../constants/budget.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function lagosMonthBounds(reference = new Date()): { start: Date; end: Date } {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
  }).format(reference);
  const [yearStr, monthStr] = ymd.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0));
  return { start, end };
}

export interface MoneyPicture {
  monthLabel: string;
  billsTotalKobo: number;
  billsCount: number;
  ledgerTotalKobo: number;
  ledgerCount: number;
  combinedTotalKobo: number;
  envelopeSpent: EnvelopeSpend;
  hasBudget: boolean;
  budgetBody: string;
  householdName?: string;
}

export async function buildMoneyPicture(
  user: User,
  reference = new Date()
): Promise<MoneyPicture> {
  const lang = langOf(user);
  const spending = await getMonthlySpending(user.id, reference);
  const membership = await getUserHouseholdMembership(user.id);

  let ledgerTotalKobo = 0;
  let ledgerCount = 0;
  let envelopeSpent = emptyEnvelopeSpend();
  let householdName: string | undefined;
  let budgetBody: string;
  let hasBudget = false;

  if (membership) {
    householdName = membership.household.name;
    const { start, end } = lagosMonthBounds(reference);
    envelopeSpent = await getHouseholdEnvelopeSpend(membership.householdId, reference);
    ledgerTotalKobo =
      envelopeSpent.needs + envelopeSpent.wants + envelopeSpent.savings;
    ledgerCount = await prisma.householdExpense.count({
      where: {
        householdId: membership.householdId,
        status: HouseholdExpenseStatus.CONFIRMED,
        occurredAt: { gte: start, lt: end },
      },
    });

    const householdStatus = await getHouseholdBudgetStatus(
      membership.householdId,
      reference
    );
    hasBudget = householdStatus.hasBudget;
    budgetBody = formatBudgetTierBlock(lang, householdStatus);
  } else {
    const status = await getBudgetStatus(user.id, reference);
    hasBudget = status.hasBudget;
    envelopeSpent = status.envelopeSpent;
    budgetBody = formatBudgetTierBlock(lang, status);
  }

  const billsTotalKobo = spending.grandTotalKobo;
  const billsCount = spending.totalCount;
  const nonBillLedger = membership
    ? envelopeSpent.wants +
      envelopeSpent.savings +
      Math.max(0, envelopeSpent.needs - billsTotalKobo)
    : 0;
  const combinedTotalKobo = billsTotalKobo + (membership ? nonBillLedger : 0);

  return {
    monthLabel: spending.monthLabel,
    billsTotalKobo,
    billsCount,
    ledgerTotalKobo,
    ledgerCount,
    combinedTotalKobo,
    envelopeSpent,
    hasBudget,
    budgetBody,
    householdName,
  };
}

export function formatMoneyPictureText(lang: Language, picture: MoneyPicture): string {
  const lines = [
    t(lang, "moneyPictureHeader", { month: picture.monthLabel }),
    t(lang, "moneyPictureBills", {
      total: formatNaira(picture.billsTotalKobo),
      count: String(picture.billsCount),
    }),
  ];

  if (picture.householdName) {
    lines.push(
      t(lang, "moneyPictureLedger", {
        name: picture.householdName,
        total: formatNaira(picture.ledgerTotalKobo),
        count: String(picture.ledgerCount),
      })
    );
  } else {
    lines.push(t(lang, "moneyPictureLedgerHint"));
  }

  lines.push(
    t(lang, "moneyPictureCombined", {
      total: formatNaira(picture.combinedTotalKobo),
    })
  );

  if (picture.hasBudget) {
    lines.push("", picture.budgetBody);
  } else {
    lines.push("", t(lang, "moneyPictureNoBudget"));
  }

  return lines.join("\n");
}

export async function sendMoneyPictureToUser(phone: string, user: User): Promise<void> {
  const lang = langOf(user);
  const picture = await buildMoneyPicture(user);
  const body = formatMoneyPictureText(lang, picture);

  await sendButtons(phone, body, [
    { id: MENU_ACTIONS.BUDGET_VIEW, title: t(lang, "budgetViewAction") },
    {
      id: picture.householdName
        ? MENU_ACTIONS.HOUSEHOLD_VIEW_LEDGER
        : MENU_ACTIONS.BUDGET_SET,
      title: picture.householdName
        ? t(lang, "householdLedgerAction")
        : t(lang, "budgetSetAction"),
    },
    { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
  ]);
}
