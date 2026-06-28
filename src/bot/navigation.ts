import type { User } from "@prisma/client";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { sendButtons, sendText } from "../services/whatsapp.js";
import { MENU_ACTIONS } from "./states.js";

export function navigationHint(lang: Language): string {
  return t(lang, "navigationHint");
}

/** Short footer for prompts and error messages during a flow. */
export function withNavigationHint(lang: Language, message: string): string {
  return `${message}\n\n${navigationHint(lang)}`;
}

/** Quick navigation buttons shown during multi-step flows. */
export async function sendFlowNavigation(phone: string, user: User) {
  const lang = getUserLanguage(user);
  await sendButtons(phone, t(lang, "navigationPrompt"), [
    { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    { id: MENU_ACTIONS.SELL_AIRTIME, title: t(lang, "sellAirtime") },
    { id: MENU_ACTIONS.HELP, title: t(lang, "help") },
  ]);
}

/** Full help guide plus main menu buttons. */
export async function sendHelpGuide(phone: string, user: User) {
  const lang = getUserLanguage(user);
  await sendText(phone, t(lang, "helpText"));
  const { sendMainMenuToUser } = await import("./router.js");
  await sendMainMenuToUser(phone, user);
}
