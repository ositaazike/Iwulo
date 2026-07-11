import { HouseholdRole } from "@prisma/client";
import { prisma } from "../db/client.js";
import {
  getBudgetStatus,
  formatWeeklyBudgetReminderText,
  getHouseholdBudgetStatus,
  formatHouseholdBudgetSummaryText,
} from "../services/budget.js";
import { getUserHouseholdMembership } from "../services/household.js";
import { sendButtons, sendText } from "../services/whatsapp.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { MENU_ACTIONS } from "../bot/states.js";

const REMINDER_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const REMINDER_COOLDOWN_MS = 6 * 24 * 60 * 60 * 1000;
const LAGOS_TZ = "Africa/Lagos";

function lagosParts(now = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: LAGOS_TZ,
    weekday: "short",
    hour: "numeric",
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  return { weekday, hour };
}

export function shouldSendWeeklyBudgetReminder(now = new Date()): boolean {
  const { weekday, hour } = lagosParts(now);
  return weekday === "Mon" && hour === 9;
}

export async function findUsersForBudgetReminders(limit = 50) {
  const cutoff = new Date(Date.now() - REMINDER_COOLDOWN_MS);
  return prisma.user.findMany({
    where: {
      marketingOptOut: false,
      budgetRemindersEnabled: true,
      OR: [{ lastBudgetReminderAt: null }, { lastBudgetReminderAt: { lt: cutoff } }],
    },
    take: limit,
    orderBy: { lastBudgetReminderAt: "asc" },
  });
}

export async function runBudgetReminderCheck(force = false): Promise<void> {
  if (!force && !shouldSendWeeklyBudgetReminder()) return;

  const users = await findUsersForBudgetReminders(40);

  for (const user of users) {
    try {
      const membership = await getUserHouseholdMembership(user.id);
      const lang = getUserLanguage(user);

      if (membership?.role === HouseholdRole.ADMIN) {
        const householdStatus = await getHouseholdBudgetStatus(membership.householdId);
        if (householdStatus.hasBudget) {
          await sendText(user.phone, formatHouseholdBudgetSummaryText(lang, householdStatus));
          await sendButtons(user.phone, t(lang, "budgetWeeklyPrompt"), [
            { id: MENU_ACTIONS.BUDGET_FAMILY_VIEW, title: t(lang, "householdViewAction") },
            { id: MENU_ACTIONS.BUDGET_PLANNER, title: t(lang, "budgetPlanner") },
            { id: MENU_ACTIONS.BUDGET_REMINDERS_OFF, title: t(lang, "budgetRemindersOffAction") },
          ]);
          await prisma.user.update({
            where: { id: user.id },
            data: { lastBudgetReminderAt: new Date() },
          });
          continue;
        }
      }

      const status = await getBudgetStatus(user.id);
      if (!status.hasBudget) continue;

      const message = formatWeeklyBudgetReminderText(lang, status);

      await sendText(user.phone, message);
      await sendButtons(user.phone, t(lang, "budgetWeeklyPrompt"), [
        { id: MENU_ACTIONS.BUDGET_VIEW, title: t(lang, "budgetViewAction") },
        { id: MENU_ACTIONS.BUDGET_FAMILY_VIEW, title: t(lang, "householdViewAction") },
        { id: MENU_ACTIONS.BUDGET_REMINDERS_OFF, title: t(lang, "budgetRemindersOffAction") },
      ]);

      await prisma.user.update({
        where: { id: user.id },
        data: { lastBudgetReminderAt: new Date() },
      });
    } catch (err) {
      console.error(`Budget reminder failed for ${user.phone}:`, err);
    }
  }
}

export function startBudgetReminderChecker() {
  const tick = () => {
    runBudgetReminderCheck().catch((err) => {
      console.error("Budget reminder check failed:", err);
    });
  };
  tick();
  return setInterval(tick, REMINDER_CHECK_INTERVAL_MS);
}
