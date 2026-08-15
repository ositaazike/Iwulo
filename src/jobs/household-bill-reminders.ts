import {
  billAssigneeLabel,
  findBillsDueForReminder,
  markBillReminded,
} from "../services/household-bills.js";
import { sendButtons, sendText } from "../services/whatsapp.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { MENU_ACTIONS } from "../bot/states.js";
import { prisma } from "../db/client.js";
import { HouseholdRole } from "@prisma/client";

const CHECK_INTERVAL_MS = 60 * 60 * 1000;

export async function runHouseholdBillReminderCheck(): Promise<void> {
  const bills = await findBillsDueForReminder();

  for (const bill of bills) {
    try {
      const target =
        bill.assignee ??
        (
          await prisma.householdMember.findFirst({
            where: { householdId: bill.householdId, role: HouseholdRole.ADMIN },
            include: { user: true },
          })
        )?.user;

      if (!target || target.marketingOptOut) {
        await markBillReminded(bill.id);
        continue;
      }

      const lang = getUserLanguage(target);
      await sendText(
        target.phone,
        t(lang, "householdBillDueReminder", {
          label: bill.label,
          family: bill.household.name,
          assignee: billAssigneeLabel(bill.assignee),
        })
      );

      const payAction =
        bill.category === "airtime"
          ? MENU_ACTIONS.BUY_AIRTIME
          : bill.category === "data"
            ? MENU_ACTIONS.BUY_DATA
            : MENU_ACTIONS.BUY_ELECTRICITY;

      await sendButtons(target.phone, t(lang, "householdBillDuePrompt"), [
        {
          id: payAction,
          title:
            bill.category === "airtime"
              ? t(lang, "buyAirtime")
              : bill.category === "data"
                ? t(lang, "buyData")
                : t(lang, "buyElectricity"),
        },
        { id: MENU_ACTIONS.BUDGET_FAMILY_MENU, title: t(lang, "householdBackAction") },
        { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
      ]);

      await markBillReminded(bill.id);
    } catch (err) {
      console.error(`Household bill reminder failed for ${bill.id}:`, err);
    }
  }
}

export function startHouseholdBillReminderChecker() {
  const tick = () => {
    runHouseholdBillReminderCheck().catch((err) => {
      console.error("Household bill reminder check failed:", err);
    });
  };
  tick();
  return setInterval(tick, CHECK_INTERVAL_MS);
}
