import type { User } from "@prisma/client";
import { getUserLanguage, inputMatchesIntent, t, type Language } from "../i18n/index.js";
import { sendList, type WhatsAppListRow } from "../services/whatsapp.js";
import { firstNameFromProfile } from "../utils/greeting.js";
import { formatNaira } from "../utils/helpers.js";
import { MENU_ACTIONS } from "./states.js";
import { assistantHeader } from "./card-ui.js";
import {
  isCryptoOfframpEnabled,
  isFlightsEnabled,
  isGiftCardsEnabled,
  isLogisticsEnabled,
  isSupermarketEnabled,
} from "../config/env.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

export function mainMenuHeader(lang: Language, user: User): string {
  const balance = formatNaira(user.walletBalanceKobo);
  const name = firstNameFromProfile(user.displayName);
  return assistantHeader(name, balance, t(lang, "mainMenuTagline"));
}

function billPayRows(lang: Language): WhatsAppListRow[] {
  return [
    {
      id: MENU_ACTIONS.BUY_ELECTRICITY,
      title: t(lang, "buyElectricityShort"),
      description: t(lang, "menuDescElectricity"),
    },
    {
      id: MENU_ACTIONS.BUY_AIRTIME,
      title: t(lang, "buyAirtime"),
      description: t(lang, "menuDescBuyAirtime"),
    },
    {
      id: MENU_ACTIONS.BUY_DATA,
      title: t(lang, "buyData"),
      description: t(lang, "menuDescData"),
    },
    {
      id: MENU_ACTIONS.BUY_EDUCATION,
      title: t(lang, "buyEducation"),
      description: t(lang, "menuDescExam"),
    },
  ];
}

function morePayRows(lang: Language): WhatsAppListRow[] {
  const rows: WhatsAppListRow[] = [
    {
      id: MENU_ACTIONS.SELL_AIRTIME,
      title: t(lang, "sellAirtime"),
      description: t(lang, "menuDescSell"),
    },
    {
      id: MENU_ACTIONS.COLLECT_PAYMENT,
      title: t(lang, "collectPayment"),
      description: t(lang, "menuDescCollect"),
    },
  ];

  if (isCryptoOfframpEnabled()) {
    rows.push({
      id: MENU_ACTIONS.SELL_CRYPTO,
      title: t(lang, "sellCrypto"),
      description: t(lang, "menuDescCrypto"),
    });
  }
  if (isGiftCardsEnabled()) {
    rows.push({
      id: MENU_ACTIONS.BUY_GIFT_CARD,
      title: t(lang, "buyGiftCard"),
      description: t(lang, "menuDescGiftCard"),
    });
  }
  if (isLogisticsEnabled()) {
    rows.push({
      id: MENU_ACTIONS.SHIP_PARCEL,
      title: t(lang, "shipParcel"),
      description: t(lang, "menuDescShip"),
    });
  }
  if (isFlightsEnabled()) {
    rows.push({
      id: MENU_ACTIONS.BOOK_FLIGHT,
      title: t(lang, "bookFlight"),
      description: t(lang, "menuDescFlight"),
    });
  }
  if (isSupermarketEnabled()) {
    rows.push({
      id: MENU_ACTIONS.BUY_SUPERMARKET,
      title: t(lang, "buySupermarket"),
      description: t(lang, "menuDescSupermarket"),
    });
  }

  rows.push({
    id: MENU_ACTIONS.BACK_TO_MENU,
    title: t(lang, "backToMenu"),
    description: t(lang, "menuDescMainMenu"),
  });

  return rows;
}

/** Primary hub — Pay / Plan / Track + wallet shortcuts. */
export async function sendMainMenuToUser(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(phone, mainMenuHeader(lang, user), t(lang, "mainMenuPrompt"), [
    {
      title: t(lang, "menuSectionPay"),
      rows: [
        {
          id: MENU_ACTIONS.HUB_PAY,
          title: t(lang, "menuHubPay"),
          description: t(lang, "menuDescHubPay"),
        },
      ],
    },
    {
      title: t(lang, "menuSectionPlan"),
      rows: [
        {
          id: MENU_ACTIONS.HUB_PLAN,
          title: t(lang, "menuHubPlan"),
          description: t(lang, "menuDescHubPlan"),
        },
      ],
    },
    {
      title: t(lang, "menuSectionTrack"),
      rows: [
        {
          id: MENU_ACTIONS.HUB_TRACK,
          title: t(lang, "menuHubTrack"),
          description: t(lang, "menuDescHubTrack"),
        },
      ],
    },
    {
      title: t(lang, "menuSectionWallet"),
      rows: [
        {
          id: MENU_ACTIONS.FUND_WALLET,
          title: t(lang, "fundWallet"),
          description: t(lang, "menuDescFund"),
        },
        {
          id: MENU_ACTIONS.VERIFY_ACCOUNT,
          title: t(lang, "verifyAccount"),
          description: t(lang, "menuDescVerify"),
        },
        {
          id: MENU_ACTIONS.HELP,
          title: t(lang, "help"),
          description: t(lang, "menuDescHelp"),
        },
      ],
    },
  ]);
}

export async function sendPayHubMenu(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(phone, t(lang, "menuHubPayTitle"), t(lang, "getStarted"), [
    { title: t(lang, "menuSectionBills"), rows: billPayRows(lang) },
    { title: t(lang, "menuSectionMorePay"), rows: morePayRows(lang) },
  ]);
}

export async function sendPlanHubMenu(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(phone, t(lang, "menuHubPlanTitle"), t(lang, "getStarted"), [
    {
      title: t(lang, "menuSectionPlan"),
      rows: [
        {
          id: MENU_ACTIONS.BUDGET_PLANNER,
          title: t(lang, "budgetPlanner"),
          description: t(lang, "menuDescBudget"),
        },
        {
          id: MENU_ACTIONS.BUDGET_VIEW,
          title: t(lang, "budgetViewAction"),
          description: t(lang, "menuDescSpending"),
        },
        {
          id: MENU_ACTIONS.BACK_TO_MENU,
          title: t(lang, "backToMenu"),
          description: t(lang, "menuDescMainMenu"),
        },
      ],
    },
  ]);
}

export async function sendTrackHubMenu(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(phone, t(lang, "menuHubTrackTitle"), t(lang, "getStarted"), [
    {
      title: t(lang, "menuSectionTrack"),
      rows: [
        {
          id: MENU_ACTIONS.MY_SPENDING,
          title: t(lang, "mySpending"),
          description: t(lang, "menuDescSpending"),
        },
        {
          id: MENU_ACTIONS.HISTORY,
          title: t(lang, "history"),
          description: t(lang, "menuDescHistory"),
        },
        {
          id: MENU_ACTIONS.BUDGET_VIEW,
          title: t(lang, "budgetViewAction"),
          description: t(lang, "menuDescBudget"),
        },
        {
          id: MENU_ACTIONS.BACK_TO_MENU,
          title: t(lang, "backToMenu"),
          description: t(lang, "menuDescMainMenu"),
        },
      ],
    },
  ]);
}

export async function sendSupportMenu(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(phone, t(lang, "supportMenu"), t(lang, "getStarted"), [
    {
      title: t(lang, "supportMenu"),
      rows: [
        {
          id: MENU_ACTIONS.HELP,
          title: t(lang, "help"),
          description: t(lang, "menuDescHelp"),
        },
        {
          id: MENU_ACTIONS.CHANGE_LANGUAGE,
          title: t(lang, "changeLanguage"),
          description: t(lang, "menuDescLanguage"),
        },
        {
          id: MENU_ACTIONS.BACK_TO_MENU,
          title: t(lang, "backToMenu"),
          description: t(lang, "menuDescMainMenu"),
        },
      ],
    },
  ]);
}

/** @returns true if the input was a menu action and was handled. */
export async function routeMenuAction(
  phone: string,
  user: User,
  sessionId: string,
  rawInput: string,
  handlers: {
    startSellAirtimeFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startCollectFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startCryptoFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startAirtimeFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startDataFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startEducationFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startGiftCardFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startShipFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startFlightFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startSupermarketFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startElectricityFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    startKycFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    handleFundWallet: (phone: string, user: User, sessionId: string) => Promise<void>;
    sendHistory: (phone: string, user: User) => Promise<void>;
    sendSpendingSummary: (phone: string, user: User) => Promise<void>;
    startBudgetFlow: (phone: string, user: User, sessionId: string) => Promise<void>;
    sendHelpGuide: (phone: string, user: User) => Promise<void>;
    sendLanguageList: (phone: string, user: User) => Promise<void>;
    sendMainMenu: (phone: string, user: User) => Promise<void>;
    sendSupportMenu: (phone: string, user: User) => Promise<void>;
    sendText: (phone: string, text: string) => Promise<void>;
    balanceMessage: (lang: Language, balance: string) => string;
  }
): Promise<boolean> {
  const input = rawInput.toLowerCase();
  const lang = langOf(user);

  if (input === MENU_ACTIONS.HUB_PAY || inputMatchesIntent(input, "pay")) {
    await sendPayHubMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.HUB_PLAN || inputMatchesIntent(input, "plan")) {
    await sendPlanHubMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.HUB_TRACK || inputMatchesIntent(input, "track")) {
    await sendTrackHubMenu(phone, user);
    return true;
  }

  if (input === MENU_ACTIONS.SELL_AIRTIME || inputMatchesIntent(input, "sell_airtime")) {
    await handlers.startSellAirtimeFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.COLLECT_PAYMENT || inputMatchesIntent(input, "collect")) {
    await handlers.startCollectFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.SELL_CRYPTO || inputMatchesIntent(input, "sell_crypto")) {
    await handlers.startCryptoFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_AIRTIME || inputMatchesIntent(input, "airtime")) {
    await handlers.startAirtimeFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_DATA || inputMatchesIntent(input, "data")) {
    await handlers.startDataFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_EDUCATION || inputMatchesIntent(input, "education")) {
    await handlers.startEducationFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_GIFT_CARD || inputMatchesIntent(input, "gift_card")) {
    await handlers.startGiftCardFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.SHIP_PARCEL || inputMatchesIntent(input, "ship_parcel")) {
    await handlers.startShipFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BOOK_FLIGHT || inputMatchesIntent(input, "book_flight")) {
    await handlers.startFlightFlow(phone, user, sessionId);
    return true;
  }
  if (
    input === MENU_ACTIONS.BUY_SUPERMARKET ||
    input === "shop" ||
    input === "supermarket" ||
    input === "grocery"
  ) {
    await handlers.startSupermarketFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_ELECTRICITY || inputMatchesIntent(input, "buy")) {
    await handlers.startElectricityFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.CHECK_BALANCE || inputMatchesIntent(input, "balance")) {
    await handlers.sendText(
      phone,
      handlers.balanceMessage(lang, formatNaira(user.walletBalanceKobo))
    );
    await handlers.sendMainMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.FUND_WALLET || inputMatchesIntent(input, "fund")) {
    await handlers.handleFundWallet(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.HISTORY || inputMatchesIntent(input, "history")) {
    await handlers.sendHistory(phone, user);
    await handlers.sendMainMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.MY_SPENDING || inputMatchesIntent(input, "spending")) {
    await handlers.sendSpendingSummary(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.BUDGET_PLANNER || inputMatchesIntent(input, "budget")) {
    await handlers.startBudgetFlow(phone, user, sessionId);
    return true;
  }
  if (/^join\s+[a-z0-9]{4,10}$/i.test(input)) {
    const household = await import("./household-budget-router.js");
    await household.handleHouseholdJoin(phone, user, sessionId, {
      id: "join-text",
      from: phone,
      type: "text",
      text: input,
    });
    return true;
  }
  if (input === MENU_ACTIONS.BUDGET_VIEW) {
    const { sendBudgetSummaryToUser } = await import("../services/budget-display.js");
    await sendBudgetSummaryToUser(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.BUDGET_SET || input === MENU_ACTIONS.BUDGET_USE_LAST) {
    const budget = await import("./budget-router.js");
    await budget.handleBudgetActionFromIdle(phone, user, sessionId, input);
    return true;
  }
  if (
    input === MENU_ACTIONS.BUDGET_FAMILY_MENU ||
    input === MENU_ACTIONS.BUDGET_FAMILY_CREATE ||
    input === MENU_ACTIONS.BUDGET_FAMILY_JOIN ||
    input === MENU_ACTIONS.BUDGET_FAMILY_VIEW ||
    input === MENU_ACTIONS.BUDGET_FAMILY_INVITE ||
    input === MENU_ACTIONS.BUDGET_FAMILY_SET ||
    input === MENU_ACTIONS.BUDGET_FAMILY_LEAVE ||
    input === MENU_ACTIONS.BUDGET_REMINDERS_ON ||
    input === MENU_ACTIONS.BUDGET_REMINDERS_OFF
  ) {
    const budget = await import("./budget-router.js");
    await budget.handleBudgetActionFromIdle(phone, user, sessionId, input);
    return true;
  }
  if (input === MENU_ACTIONS.VERIFY_ACCOUNT || inputMatchesIntent(input, "verify")) {
    await handlers.startKycFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.HELP || inputMatchesIntent(input, "help")) {
    await handlers.sendHelpGuide(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.CHANGE_LANGUAGE || inputMatchesIntent(input, "language")) {
    await handlers.sendLanguageList(phone, user);
    return true;
  }
  if (
    input === MENU_ACTIONS.SERVICES ||
    input === MENU_ACTIONS.MORE_OPTIONS ||
    inputMatchesIntent(input, "services") ||
    inputMatchesIntent(input, "more")
  ) {
    await handlers.sendMainMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.SUPPORT || inputMatchesIntent(input, "support")) {
    await handlers.sendSupportMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.BACK_TO_MENU || inputMatchesIntent(input, "main_menu")) {
    await handlers.sendMainMenu(phone, user);
    return true;
  }

  return false;
}
