import type { User } from "@prisma/client";
import { sendButtons } from "../services/whatsapp.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { formatBudgetSummaryText, getBudgetStatus } from "./budget.js";
import { MENU_ACTIONS } from "../bot/states.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

export async function sendBudgetSummaryToUser(phone: string, user: User) {
  const lang = langOf(user);
  const status = await getBudgetStatus(user.id);
  const body = formatBudgetSummaryText(lang, status);

  if (!status.hasBudget) {
    await sendButtons(phone, body, [
      { id: MENU_ACTIONS.BUDGET_SET, title: t(lang, "budgetSetAction") },
      { id: MENU_ACTIONS.BUDGET_USE_LAST, title: t(lang, "budgetUseLastAction") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return;
  }

  await sendButtons(phone, body, [
    { id: MENU_ACTIONS.BUDGET_SET, title: t(lang, "budgetUpdateAction") },
    { id: MENU_ACTIONS.BUDGET_USE_LAST, title: t(lang, "budgetUseLastAction") },
    { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
  ]);
}
