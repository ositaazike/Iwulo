export {
  ConversationState as BotState,
} from "@prisma/client";

export const MENU_ACTIONS = {
  BUY_ELECTRICITY: "buy_electricity",
  BUY_AIRTIME: "buy_airtime",
  BUY_DATA: "buy_data",
  CHECK_BALANCE: "check_balance",
  FUND_WALLET: "fund_wallet",
  HISTORY: "history",
  HELP: "help",
  CHANGE_LANGUAGE: "change_language",
  SERVICES: "services",
  MORE_OPTIONS: "more_options",
  SUPPORT: "support",
  BACK_TO_MENU: "back_to_menu",
  CANCEL: "cancel",
  CONFIRM: "confirm",
  METER_PREPAID: "meter_prepaid",
  METER_POSTPAID: "meter_postpaid",
  CONFIRM_METER: "confirm_meter",
  REENTER_METER: "reenter_meter",
  PAY_WALLET: "pay_wallet",
  PAY_LINK: "pay_link",
  PAY_TRANSFER: "pay_transfer",
  MY_SPENDING: "my_spending",
  VERIFY_ACCOUNT: "verify_account",
  KYC_CONFIRM_YES: "kyc_confirm_yes",
  KYC_CONFIRM_NO: "kyc_confirm_no",
  CONFIRM_PAY: "confirm_pay",
  USE_MY_NUMBER: "use_my_number",
  BUY_SUPERMARKET: "buy_supermarket",
} as const;

export const AMOUNT_BUTTON_PREFIX = "amount_";
export const DISCO_LIST_PREFIX = "disco_";
export const TELCO_LIST_PREFIX = "telco_";
export const DATA_PLAN_PREFIX = "data_plan_";
export const LANG_PREFIX = "lang_";
export const BANK_LIST_PREFIX = "bank_";
