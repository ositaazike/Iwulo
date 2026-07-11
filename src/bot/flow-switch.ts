import { ConversationState, type User } from "@prisma/client";
import { resetSession } from "../db/session.js";
import { getUserLanguage, inputMatchesIntent, t } from "../i18n/index.js";
import { formatNaira } from "../utils/helpers.js";
import { sendText, type InboundMessage } from "../services/whatsapp.js";
import { MENU_ACTIONS } from "./states.js";

const ACTIVE_FLOW_STATES = new Set<ConversationState>([
  ConversationState.SELECT_DISCO,
  ConversationState.SELECT_METER_TYPE,
  ConversationState.ENTER_METER,
  ConversationState.CONFIRM_METER,
  ConversationState.SELECT_TELCO,
  ConversationState.ENTER_RECIPIENT_PHONE,
  ConversationState.SELECT_DATA_PLAN,
  ConversationState.SELECT_EDUCATION,
  ConversationState.SELECT_EDUCATION_PLAN,
  ConversationState.SELECT_GIFT_CARD_BRAND,
  ConversationState.SELECT_GIFT_CARD_PLAN,
  ConversationState.ENTER_JAMB_PROFILE,
  ConversationState.CONFIRM_JAMB_PROFILE,
  ConversationState.SELECT_SELL_TELCO,
  ConversationState.ENTER_SELL_AMOUNT,
  ConversationState.SELECT_SELL_PAYOUT,
  ConversationState.AWAITING_AIRTIME_TRANSFER,
  ConversationState.ENTER_AMOUNT,
  ConversationState.REVIEW_ORDER,
  ConversationState.FUND_WALLET,
  ConversationState.KYC_ENTER_BVN,
  ConversationState.KYC_CONFIRM_DOB,
  ConversationState.KYC_CONFIRM_IDENTITY,
  ConversationState.KYC_SELECT_BANK,
  ConversationState.KYC_ENTER_ACCOUNT,
  ConversationState.COLLECT_ENTER_AMOUNT,
  ConversationState.CRYPTO_SELECT_NETWORK,
  ConversationState.CRYPTO_ENTER_AMOUNT,
  ConversationState.CRYPTO_CONFIRM,
  ConversationState.SHIP_SELECT_SIZE,
  ConversationState.SHIP_ENTER_PICKUP,
  ConversationState.SHIP_ENTER_DROPOFF,
  ConversationState.SHIP_REVIEW_QUOTE,
  ConversationState.FLIGHT_SELECT_ROUTE,
  ConversationState.FLIGHT_ENTER_DATE,
  ConversationState.FLIGHT_SELECT_OFFER,
  ConversationState.FLIGHT_ENTER_PASSENGER,
  ConversationState.FLIGHT_REVIEW_QUOTE,
  ConversationState.SUPERMARKET_MENU,
  ConversationState.SUPERMARKET_BROWSE,
  ConversationState.SUPERMARKET_SEARCH,
  ConversationState.SUPERMARKET_VIEW_CART,
  ConversationState.BUDGET_MENU,
  ConversationState.BUDGET_SELECT_TIER,
  ConversationState.BUDGET_ENTER_INCOME,
  ConversationState.BUDGET_ENTER_AMOUNT,
  ConversationState.BUDGET_CONFIRM,
  ConversationState.BUDGET_HOUSEHOLD_NAME,
  ConversationState.BUDGET_HOUSEHOLD_JOIN,
]);

type SwitchAction =
  | "main_menu"
  | "services_menu"
  | "more_options"
  | "support"
  | "language"
  | "electricity"
  | "airtime"
  | "data"
  | "education"
  | "gift_card"
  | "ship_parcel"
  | "book_flight"
  | "sell_airtime"
  | "sell_crypto"
  | "balance"
  | "fund"
  | "history"
  | "spending"
  | "budget"
  | "verify"
  | "help"
  | "cancel"
  | "supermarket";

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function detectSwitchAction(rawInput: string, isText: boolean): SwitchAction | null {
  if (rawInput === MENU_ACTIONS.BACK_TO_MENU) return "main_menu";
  if (rawInput === MENU_ACTIONS.SERVICES) return "services_menu";
  if (rawInput === MENU_ACTIONS.MORE_OPTIONS) return "more_options";
  if (rawInput === MENU_ACTIONS.SUPPORT) return "support";
  if (rawInput === MENU_ACTIONS.CHANGE_LANGUAGE) return "language";
  if (rawInput === MENU_ACTIONS.BUY_ELECTRICITY) return "electricity";
  if (rawInput === MENU_ACTIONS.BUY_AIRTIME) return "airtime";
  if (rawInput === MENU_ACTIONS.BUY_DATA) return "data";
  if (rawInput === MENU_ACTIONS.BUY_EDUCATION) return "education";
  if (rawInput === MENU_ACTIONS.BUY_GIFT_CARD) return "gift_card";
  if (rawInput === MENU_ACTIONS.SHIP_PARCEL) return "ship_parcel";
  if (rawInput === MENU_ACTIONS.BOOK_FLIGHT) return "book_flight";
  if (rawInput === MENU_ACTIONS.BUY_SUPERMARKET) return "supermarket";
  if (rawInput === MENU_ACTIONS.SELL_AIRTIME) return "sell_airtime";
  if (rawInput === MENU_ACTIONS.SELL_CRYPTO) return "sell_crypto";
  if (rawInput === MENU_ACTIONS.CHECK_BALANCE) return "balance";
  if (rawInput === MENU_ACTIONS.FUND_WALLET) return "fund";
  if (rawInput === MENU_ACTIONS.HISTORY) return "history";
  if (rawInput === MENU_ACTIONS.MY_SPENDING) return "spending";
  if (rawInput === MENU_ACTIONS.BUDGET_PLANNER) return "budget";
  if (rawInput === MENU_ACTIONS.VERIFY_ACCOUNT) return "verify";
  if (rawInput === MENU_ACTIONS.HELP) return "help";
  if (rawInput === MENU_ACTIONS.CANCEL) return "cancel";

  if (!isText) return null;

  const input = rawInput.toLowerCase().replace(/_/g, " ");
  if (inputMatchesIntent(input, "main_menu")) return "main_menu";
  if (inputMatchesIntent(input, "sell_airtime")) return "sell_airtime";
  if (inputMatchesIntent(input, "sell_crypto")) return "sell_crypto";
  if (inputMatchesIntent(input, "airtime")) return "airtime";
  if (inputMatchesIntent(input, "data")) return "data";
  if (inputMatchesIntent(input, "education")) return "education";
  if (inputMatchesIntent(input, "gift_card")) return "gift_card";
  if (inputMatchesIntent(input, "ship_parcel")) return "ship_parcel";
  if (inputMatchesIntent(input, "book_flight")) return "book_flight";
  if (input === "shop" || input === "supermarket" || input === "grocery") return "supermarket";
  if (inputMatchesIntent(input, "buy")) return "electricity";
  if (inputMatchesIntent(input, "services")) return "services_menu";
  if (inputMatchesIntent(input, "more")) return "more_options";
  if (inputMatchesIntent(input, "support")) return "support";
  if (inputMatchesIntent(input, "language")) return "language";
  if (inputMatchesIntent(input, "balance")) return "balance";
  if (inputMatchesIntent(input, "fund")) return "fund";
  if (inputMatchesIntent(input, "history")) return "history";
  if (inputMatchesIntent(input, "spending")) return "spending";
  if (inputMatchesIntent(input, "budget")) return "budget";
  if (inputMatchesIntent(input, "verify")) return "verify";
  if (inputMatchesIntent(input, "help")) return "help";
  if (inputMatchesIntent(input, "cancel")) return "cancel";

  return null;
}

/** Abandon the current flow and jump to another service or menu when the customer asks. */
export async function tryFlowSwitch(
  msg: InboundMessage,
  user: User,
  session: { id: string; state: ConversationState }
): Promise<boolean> {
  if (!ACTIVE_FLOW_STATES.has(session.state)) return false;

  const rawInput = getInput(msg);
  if (!rawInput) return false;

  const action = detectSwitchAction(rawInput, msg.type === "text" || msg.fromVoice === true);
  if (!action) return false;

  const phone = msg.from;
  const lang = getUserLanguage(user);

  await resetSession(session.id);

  const router = await import("./router.js");
  const telecom = await import("./telecom-router.js");

  switch (action) {
    case "cancel":
      await sendText(phone, t(lang, "cancelled"));
      await router.sendMainMenuToUser(phone, user);
      return true;
    case "main_menu":
      await router.sendMainMenuToUser(phone, user);
      return true;
    case "services_menu":
      await router.sendServicesMenu(phone, user);
      return true;
    case "more_options":
      await router.sendMoreOptionsMenu(phone, user);
      return true;
    case "support":
      await router.sendSupportMenu(phone, user);
      return true;
    case "language":
      await router.sendLanguageList(phone, user);
      return true;
    case "electricity":
      await router.startElectricityFlow(phone, user, session.id);
      return true;
    case "airtime":
      await telecom.startAirtimeFlow(phone, user, session.id);
      return true;
    case "data":
      await telecom.startDataFlow(phone, user, session.id);
      return true;
    case "education": {
      const education = await import("./education-router.js");
      await education.startEducationFlow(phone, user, session.id);
      return true;
    }
    case "gift_card": {
      const giftcard = await import("./giftcard-router.js");
      await giftcard.startGiftCardFlow(phone, user, session.id);
      return true;
    }
    case "ship_parcel": {
      const logistics = await import("./logistics-router.js");
      await logistics.startShipFlow(phone, user, session.id);
      return true;
    }
    case "book_flight": {
      const flight = await import("./flight-router.js");
      await flight.startFlightFlow(phone, user, session.id);
      return true;
    }
    case "supermarket": {
      const { startSupermarketFlow } = await import("./supermarket-router.js");
      await startSupermarketFlow(phone, user, session.id);
      return true;
    }
    case "sell_airtime": {
      const sell = await import("./airtime-sell-router.js");
      await sell.startSellAirtimeFlow(phone, user, session.id);
      return true;
    }
    case "sell_crypto": {
      const crypto = await import("./crypto-router.js");
      await crypto.startCryptoFlow(phone, user, session.id);
      return true;
    }
    case "balance":
      await sendText(
        phone,
        t(lang, "balanceMessage", { balance: formatNaira(user.walletBalanceKobo) })
      );
      await router.sendMainMenuToUser(phone, user);
      return true;
    case "fund":
      await router.handleFundWalletFlow(phone, user, session.id);
      return true;
    case "history":
      await router.sendHistoryToUser(phone, user);
      await router.sendMainMenuToUser(phone, user);
      return true;
    case "spending": {
      const { sendSpendingSummaryToUser } = await import("../services/spending-display.js");
      await sendSpendingSummaryToUser(phone, user);
      return true;
    }
    case "budget": {
      const budget = await import("./budget-router.js");
      await budget.startBudgetFlow(phone, user, session.id);
      return true;
    }
    case "verify":
      await router.startKycFlow(phone, user, session.id);
      return true;
    case "help": {
      const { sendHelpGuide } = await import("./navigation.js");
      await sendHelpGuide(phone, user);
      return true;
    }
  }
}
