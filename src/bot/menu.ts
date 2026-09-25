import type { User } from "@prisma/client";
import { getUserLanguage, inputMatchesIntent, t, type Language } from "../i18n/index.js";
import type { MessageKey } from "../i18n/messages.js";
import { sendList, sendText, type WhatsAppListRow } from "../services/whatsapp.js";
import { firstNameFromProfile } from "../utils/greeting.js";
import { formatNaira } from "../utils/helpers.js";
import { MENU_ACTIONS } from "./states.js";
import { assistantHeader } from "./card-ui.js";
import { isBusinessAccount } from "../services/account-type.js";
import { isAirtimeBuyEnabled } from "../constants/airtime-buy.js";
import {
  isCryptoOfframpEnabled,
  isFlightsEnabled,
  isGiftCardsEnabled,
  isLogisticsEnabled,
  isSupermarketEnabled,
  isPaymentsMenuEnabled,
} from "../config/env.js";

const MENU_ACTION_IDS = new Set<string>(Object.values(MENU_ACTIONS));

/** List/button picks use stable ids — don't treat them as free-text keyword matches. */
function freeTextIntent(input: string, intent: Parameters<typeof inputMatchesIntent>[1]): boolean {
  if (MENU_ACTION_IDS.has(input)) return false;
  return inputMatchesIntent(input, intent);
}

function langOf(user: User): Language {
  return getUserLanguage(user);
}

async function ackHubChoice(phone: string, lang: Language, choiceKey: MessageKey) {
  await sendText(phone, t(lang, "hubChoiceAck", { choice: t(lang, choiceKey) }));
}

const MENU_CHOICE_LABEL: Partial<Record<string, MessageKey>> = {
  [MENU_ACTIONS.HUB_PAY]: "menuHubPay",
  [MENU_ACTIONS.HUB_PLAN]: "menuHubMoney",
  [MENU_ACTIONS.HUB_MONEY]: "menuHubMoney",
  [MENU_ACTIONS.HUB_TRACK]: "menuHubMoney",
  [MENU_ACTIONS.HUB_ACCOUNT]: "menuHubAccount",
  [MENU_ACTIONS.BUY_ELECTRICITY]: "buyElectricityShort",
  [MENU_ACTIONS.BUY_AIRTIME]: "buyAirtime",
  [MENU_ACTIONS.BUY_DATA]: "buyData",
  [MENU_ACTIONS.BUY_EDUCATION]: "buyEducation",
  [MENU_ACTIONS.SELL_AIRTIME]: "sellAirtime",
  [MENU_ACTIONS.COLLECT_PAYMENT]: "collectPayment",
  [MENU_ACTIONS.SELL_CRYPTO]: "sellCrypto",
  [MENU_ACTIONS.BUY_GIFT_CARD]: "buyGiftCard",
  [MENU_ACTIONS.SHIP_PARCEL]: "shipParcel",
  [MENU_ACTIONS.BOOK_FLIGHT]: "bookFlight",
  [MENU_ACTIONS.BUY_SUPERMARKET]: "buySupermarket",
  [MENU_ACTIONS.BUDGET_PLANNER]: "budgetPlanner",
  [MENU_ACTIONS.BUDGET_VIEW]: "budgetViewAction",
  [MENU_ACTIONS.MY_SPENDING]: "mySpending",
  [MENU_ACTIONS.HISTORY]: "history",
  [MENU_ACTIONS.FUND_WALLET]: "fundWallet",
  [MENU_ACTIONS.PAY_HOUSEHOLD]: "payFromHouseWallet",
  [MENU_ACTIONS.VERIFY_ACCOUNT]: "verifyAccount",
  [MENU_ACTIONS.HELP]: "help",
  [MENU_ACTIONS.HOUSEHOLD_VIEW_LEDGER]: "householdLedgerAction",
  [MENU_ACTIONS.BUDGET_FAMILY_CONTRIBUTE]: "householdContributeAction",
  [MENU_ACTIONS.BUDGET_FAMILY_MENU]: "householdSection",
};

async function ackMenuChoice(phone: string, lang: Language, input: string) {
  const labelKey = MENU_CHOICE_LABEL[input];
  if (labelKey) await ackHubChoice(phone, lang, labelKey);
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
  ];
}

function morePayRows(lang: Language, user: User): WhatsAppListRow[] {
  const rows: WhatsAppListRow[] = [];

  if (isAirtimeBuyEnabled()) {
    rows.push({
      id: MENU_ACTIONS.SELL_AIRTIME,
      title: t(lang, "sellAirtime"),
      description: t(lang, "menuDescSell"),
    });
  }

  // Collect stays for existing merchants only — no business-account upsell.
  if (isBusinessAccount(user)) {
    rows.push({
      id: MENU_ACTIONS.COLLECT_PAYMENT,
      title: t(lang, "collectPayment"),
      description: t(lang, "menuDescCollect"),
    });
  }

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

  return rows;
}

function backToMenuRow(lang: Language): WhatsAppListRow {
  return {
    id: MENU_ACTIONS.BACK_TO_MENU,
    title: t(lang, "backToMenu"),
    description: t(lang, "menuDescMainMenu"),
  };
}

function accountMenuRows(lang: Language): WhatsAppListRow[] {
  return [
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
      id: MENU_ACTIONS.HISTORY,
      title: t(lang, "history"),
      description: t(lang, "menuDescHistory"),
    },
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
  ];
}

/**
 * Primary menu = household-first.
 * Family → Pay habits → Plan → Account (max 10 WhatsApp list rows).
 */
export async function sendMainMenuToUser(phone: string, user: User) {
  const lang = langOf(user);
  const { getUserHouseholdMembership } = await import("../services/household.js");
  const membership = await getUserHouseholdMembership(user.id);
  const header = mainMenuHeader(lang, user);

  const moneyRows: WhatsAppListRow[] = [
    {
      id: MENU_ACTIONS.MY_BREAKDOWN,
      title: "My breakdown",
      description: "Weekly or monthly spending by category",
    },
    {
      id: MENU_ACTIONS.CIRCLES_MENU,
      title: "Circles & contributions",
      description: "Ajo, savings goals and joint contributions",
    },
  ];

  if (membership) {
    moneyRows.push({
      id: MENU_ACTIONS.HOUSEHOLD_VIEW_LEDGER,
      title: "Household ledger",
      description: "Shared family expenses",
    });
  }

  if (isBusinessAccount(user)) {
    moneyRows.push({
      id: MENU_ACTIONS.COLLECT_PAYMENT,
      title: "Iwulo Collect",
      description: "Collect levies, dues, fees and invoices",
    });
  }

  const sections: Array<{ title: string; rows: WhatsAppListRow[] }> = [
    {
      title: "Track money",
      rows: moneyRows,
    },
  ];

  if (isPaymentsMenuEnabled()) {
    sections.push({
      title: t(lang, "menuSectionPay"),
      rows: [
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
          id: MENU_ACTIONS.FUND_WALLET,
          title: t(lang, "fundWallet"),
          description: t(lang, "menuDescFund"),
        },
      ],
    });
  }

  await sendList(
    phone,
    header,
    isPaymentsMenuEnabled()
      ? "Log spending or pay a bill."
      : "Log spending in chat, then check your breakdown.",
    sections
  );
}

export async function sendPayHubMenu(phone: string, user: User) {
  const lang = langOf(user);
  const more = morePayRows(lang, user);
  const bills = billPayRows(lang);
  const sections =
    more.length > 0
      ? [
          { title: t(lang, "menuSectionBills"), rows: bills },
          { title: t(lang, "menuSectionMorePay"), rows: [...more, backToMenuRow(lang)] },
        ]
      : [{ title: t(lang, "menuSectionBills"), rows: [...bills, backToMenuRow(lang)] }];
  await sendList(phone, t(lang, "menuHubPayTitle"), t(lang, "getStarted"), sections);
}

/** Family money hub — household first, then budget. */
export async function sendMoneyHubMenu(phone: string, user: User) {
  const household = await import("./household-budget-router.js");
  await household.sendHouseWalletHome(phone, user);
}

/** @deprecated Use sendMoneyHubMenu */
export async function sendPlanHubMenu(phone: string, user: User) {
  await sendMoneyHubMenu(phone, user);
}

/** @deprecated Track merged into Family money */
export async function sendTrackHubMenu(phone: string, user: User) {
  await sendMoneyHubMenu(phone, user);
}

export async function sendAccountHubMenu(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(phone, t(lang, "menuHubAccountTitle"), t(lang, "getStarted"), [
    {
      title: t(lang, "menuSectionAccount"),
      rows: [
        ...accountMenuRows(lang),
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
  await sendAccountHubMenu(phone, user);
}

async function sendBreakdownMenuAfterResult(phone: string) {
  const { sendBreakdownMenu } = await import("./personal-expense-router.js");
  await sendBreakdownMenu(phone);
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

  const collect = await import("./collection-router.js");
  if (await collect.tryHandleCollectIdleAction(phone, user, sessionId, rawInput)) {
    return true;
  }

  const circles = await import("./circles-router.js");
  if (await circles.tryHandleCircleIdleAction(phone, user, sessionId, rawInput)) {
    return true;
  }

  if (input === MENU_ACTIONS.MY_BREAKDOWN) {
    const { sendBreakdownMenu } = await import("./personal-expense-router.js");
    await sendBreakdownMenu(phone);
    return true;
  }
  if (input === MENU_ACTIONS.BREAKDOWN_WEEK || input === MENU_ACTIONS.BREAKDOWN_MONTH) {
    const { sendPersonalBreakdown } = await import("./personal-expense-router.js");
    await sendPersonalBreakdown(
      phone,
      user,
      input === MENU_ACTIONS.BREAKDOWN_WEEK ? "week" : "month"
    );
    await sendBreakdownMenuAfterResult(phone);
    return true;
  }

  const paymentIntent =
    input === MENU_ACTIONS.HUB_PAY ||
    input === MENU_ACTIONS.BUY_ELECTRICITY ||
    input === MENU_ACTIONS.BUY_AIRTIME ||
    input === MENU_ACTIONS.BUY_DATA ||
    input === MENU_ACTIONS.FUND_WALLET ||
    freeTextIntent(input, "pay") ||
    freeTextIntent(input, "buy") ||
    freeTextIntent(input, "airtime") ||
    freeTextIntent(input, "data") ||
    freeTextIntent(input, "fund");

  if (!isPaymentsMenuEnabled() && paymentIntent) {
    await handlers.sendText(
      phone,
      "Bills and wallet payments are not enabled on this environment yet. You can still log expenses and view My breakdown."
    );
    await handlers.sendMainMenu(phone, user);
    return true;
  }

  if (input === MENU_ACTIONS.BUDGET_PLANNER || freeTextIntent(input, "budget")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startBudgetFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUDGET_VIEW) {
    await ackMenuChoice(phone, lang, input);
    const { sendBudgetSummaryToUser } = await import("../services/budget-display.js");
    await sendBudgetSummaryToUser(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.HOUSEHOLD_VIEW_LEDGER) {
    const { sendHouseholdLedger } = await import("./household-expense-router.js");
    await sendHouseholdLedger(phone, user);
    await sendMoneyHubMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.BUDGET_SET || input === MENU_ACTIONS.BUDGET_USE_LAST) {
    const budget = await import("./budget-router.js");
    await budget.handleBudgetActionFromIdle(phone, user, sessionId, input);
    return true;
  }
  if (
    input === MENU_ACTIONS.BUDGET_FAMILY_MENU ||
    input === MENU_ACTIONS.HOUSEHOLD_MENU ||
    input === MENU_ACTIONS.HOUSEHOLD_WALLET_MORE ||
    input === MENU_ACTIONS.BUDGET_FAMILY_CREATE ||
    input === MENU_ACTIONS.BUDGET_FAMILY_JOIN ||
    input === MENU_ACTIONS.BUDGET_FAMILY_VIEW ||
    input === MENU_ACTIONS.BUDGET_FAMILY_INVITE ||
    input === MENU_ACTIONS.BUDGET_FAMILY_SET ||
    input === MENU_ACTIONS.BUDGET_FAMILY_LEAVE ||
    input === MENU_ACTIONS.BUDGET_FAMILY_RENAME ||
    input === MENU_ACTIONS.BUDGET_FAMILY_CONTRIBUTE ||
    input === MENU_ACTIONS.BUDGET_FAMILY_BILLS ||
    input === MENU_ACTIONS.BUDGET_FAMILY_TRANSFER ||
    input === MENU_ACTIONS.BUDGET_REMINDERS_ON ||
    input === MENU_ACTIONS.BUDGET_REMINDERS_OFF
  ) {
    const budget = await import("./budget-router.js");
    await budget.handleBudgetActionFromIdle(phone, user, sessionId, input);
    return true;
  }
  if (input.startsWith(MENU_ACTIONS.HOUSEHOLD_TRANSFER_PREFIX)) {
    const household = await import("./household-budget-router.js");
    await household.handleAdminTransferPick(phone, user, sessionId, input);
    return true;
  }
  if (input.startsWith(MENU_ACTIONS.HOUSEHOLD_BILL_ASSIGN_PREFIX)) {
    const household = await import("./household-bills-router.js");
    await household.handleBillAssignPick(phone, user, sessionId, input);
    return true;
  }

  if (
    input === MENU_ACTIONS.HUB_MONEY ||
    input === MENU_ACTIONS.HUB_PLAN ||
    input === MENU_ACTIONS.HUB_TRACK ||
    freeTextIntent(input, "plan") ||
    freeTextIntent(input, "track")
  ) {
    await ackMenuChoice(phone, lang, input);
    await sendMoneyHubMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.HUB_PAY || freeTextIntent(input, "pay")) {
    await ackMenuChoice(phone, lang, input);
    await sendPayHubMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.HUB_ACCOUNT || freeTextIntent(input, "support")) {
    await ackMenuChoice(phone, lang, input);
    await sendAccountHubMenu(phone, user);
    return true;
  }

  if (input === MENU_ACTIONS.SELL_AIRTIME || freeTextIntent(input, "sell_airtime")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startSellAirtimeFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.COLLECT_PAYMENT || freeTextIntent(input, "collect")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startCollectFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.COLLECT_NEW) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startCollectFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.SELL_CRYPTO || freeTextIntent(input, "sell_crypto")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startCryptoFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_AIRTIME || freeTextIntent(input, "airtime")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startAirtimeFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_DATA || freeTextIntent(input, "data")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startDataFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_EDUCATION || freeTextIntent(input, "education")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startEducationFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_GIFT_CARD || freeTextIntent(input, "gift_card")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startGiftCardFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.SHIP_PARCEL || freeTextIntent(input, "ship_parcel")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startShipFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BOOK_FLIGHT || freeTextIntent(input, "book_flight")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startFlightFlow(phone, user, sessionId);
    return true;
  }
  if (
    input === MENU_ACTIONS.BUY_SUPERMARKET ||
    input === "shop" ||
    input === "supermarket" ||
    input === "grocery"
  ) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startSupermarketFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.BUY_ELECTRICITY || freeTextIntent(input, "buy")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startElectricityFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.CHECK_BALANCE || freeTextIntent(input, "balance")) {
    await handlers.sendText(
      phone,
      handlers.balanceMessage(lang, formatNaira(user.walletBalanceKobo))
    );
    await handlers.sendMainMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.FUND_WALLET || freeTextIntent(input, "fund")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.handleFundWallet(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.HISTORY || freeTextIntent(input, "history")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.sendHistory(phone, user);
    await sendAccountHubMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.MY_SPENDING || freeTextIntent(input, "spending")) {
    await ackMenuChoice(phone, lang, input);
    const { sendMoneyPictureToUser } = await import("../services/money-picture.js");
    await sendMoneyPictureToUser(phone, user);
    return true;
  }
  // Invite deep-link / chat: "join ABC12X" or bare 6-char invite code
  if (
    /^join\s+[a-hj-np-z2-9]{4,10}$/i.test(input) ||
    /^[a-hj-np-z2-9]{6}$/i.test(input)
  ) {
    const household = await import("./household-budget-router.js");
    await household.handleHouseholdJoin(phone, user, sessionId, {
      id: "join-text",
      from: phone,
      type: "text",
      text: input,
    });
    return true;
  }
  if (input === MENU_ACTIONS.VERIFY_ACCOUNT || freeTextIntent(input, "verify")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.startKycFlow(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.HELP || freeTextIntent(input, "help")) {
    await ackMenuChoice(phone, lang, input);
    await handlers.sendHelpGuide(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.CHANGE_LANGUAGE || freeTextIntent(input, "language")) {
    await handlers.sendLanguageList(phone, user);
    return true;
  }
  if (input === "more" || input === MENU_ACTIONS.HOUSEHOLD_WALLET_MORE) {
    const household = await import("./household-budget-router.js");
    await household.sendHouseholdBudgetMenu(phone, user);
    return true;
  }
  if (
    input === MENU_ACTIONS.SERVICES ||
    input === MENU_ACTIONS.MORE_OPTIONS ||
    freeTextIntent(input, "services")
  ) {
    await handlers.sendMainMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.SUPPORT) {
    await sendAccountHubMenu(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.BACK_TO_MENU || freeTextIntent(input, "main_menu")) {
    await handlers.sendMainMenu(phone, user);
    return true;
  }

  return false;
}
