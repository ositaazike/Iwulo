import { prisma } from "../db/client.js";
import { buildProactiveNudge, findUsersForProactiveNudges } from "../services/insights.js";
import { sendButtons, sendText } from "../services/whatsapp.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { MENU_ACTIONS } from "../bot/states.js";

const NUDGE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export async function runProactiveNudgeCheck(): Promise<void> {
  const users = await findUsersForProactiveNudges(30);

  for (const user of users) {
    try {
      const nudge = await buildProactiveNudge(user);
      if (!nudge) continue;

      const lang = getUserLanguage(user);
      const message = t(lang, nudge.messageKey, nudge.params);

      await sendText(user.phone, message);
      const buttons =
        nudge.type === "envelope_overspend" ||
        nudge.type === "goal_checkin" ||
        nudge.type === "ledger_quiet"
          ? [
              { id: MENU_ACTIONS.BUDGET_VIEW, title: t(lang, "budgetViewAction") },
              { id: MENU_ACTIONS.MY_SPENDING, title: t(lang, "mySpending") },
              { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
            ]
          : [
              { id: MENU_ACTIONS.SERVICES, title: t(lang, "servicesOptions") },
              { id: MENU_ACTIONS.MY_SPENDING, title: t(lang, "mySpending") },
              { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
            ];
      await sendButtons(user.phone, t(lang, "navigationPrompt"), buttons);

      await prisma.user.update({
        where: { id: user.id },
        data: { lastProactiveNudgeAt: new Date() },
      });
    } catch (err) {
      console.error(`Proactive nudge failed for ${user.phone}:`, err);
    }
  }
}

export function startProactiveNudgeChecker() {
  const tick = () => {
    runProactiveNudgeCheck().catch((err) => {
      console.error("Proactive nudge check failed:", err);
    });
  };
  tick();
  return setInterval(tick, NUDGE_CHECK_INTERVAL_MS);
}
