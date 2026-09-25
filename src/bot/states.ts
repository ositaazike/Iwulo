export {
  ConversationState as BotState,
} from "@prisma/client";

export const MENU_ACTIONS = {
  BUY_ELECTRICITY: "buy_electricity",
  BUY_AIRTIME: "buy_airtime",
  BUY_DATA: "buy_data",
  BUY_EDUCATION: "buy_education",
  BUY_GIFT_CARD: "buy_gift_card",
  CHECK_BALANCE: "check_balance",
  FUND_WALLET: "fund_wallet",
  HISTORY: "history",
  HELP: "help",
  CHANGE_LANGUAGE: "change_language",
  SERVICES: "services",
  MORE_OPTIONS: "more_options",
  SUPPORT: "support",
  HUB_PAY: "hub_pay",
  HUB_PLAN: "hub_plan",
  /** @deprecated Prefer HUB_MONEY — kept for old list replies */
  HUB_TRACK: "hub_track",
  HUB_MONEY: "hub_money",
  HUB_ACCOUNT: "hub_account",
  BACK_TO_MENU: "back_to_menu",
  CANCEL: "cancel",
  CONFIRM: "confirm",
  METER_PREPAID: "meter_prepaid",
  METER_POSTPAID: "meter_postpaid",
  CONFIRM_METER: "confirm_meter",
  REENTER_METER: "reenter_meter",
  PAY_WALLET: "pay_wallet",
  PAY_HOUSEHOLD: "pay_household",
  PAY_LINK: "pay_link",
  PAY_TRANSFER: "pay_transfer",
  MY_SPENDING: "my_spending",
  MY_BREAKDOWN: "my_breakdown",
  BREAKDOWN_WEEK: "breakdown_week",
  BREAKDOWN_MONTH: "breakdown_month",
  BUDGET_PLANNER: "budget_planner",
  BUDGET_VIEW: "budget_view",
  BUDGET_SET: "budget_set",
  BUDGET_USE_LAST: "budget_use_last",
  BUDGET_SKIP: "budget_skip",
  BUDGET_CONFIRM_YES: "budget_confirm_yes",
  BUDGET_TIER_FLEX: "budget_tier_flex",
  BUDGET_TIER_ZERO: "budget_tier_zero",
  BUDGET_TIER_CUSTOM: "budget_tier_custom",
  BUDGET_FLEX_ACCEPT: "budget_flex_accept",
  BUDGET_FLEX_ADJUST: "budget_flex_adjust",
  BUDGET_ZERO_WANTS_SKIP: "budget_zero_wants_skip",
  BUDGET_GOAL_SAVE: "budget_goal_save",
  BUDGET_GOAL_CUT: "budget_goal_cut",
  BUDGET_GOAL_EMERGENCY: "budget_goal_emergency",
  BUDGET_GOAL_TRACK: "budget_goal_track",
  BUDGET_ADJUST_NEEDS: "budget_adjust_needs",
  BUDGET_ADJUST_WANTS: "budget_adjust_wants",
  BUDGET_ADJUST_SAVINGS: "budget_adjust_savings",
  BUDGET_COACH_SKIP_NOTES: "budget_coach_skip_notes",
  BUDGET_FAMILY_MENU: "budget_family_menu",
  BUDGET_FAMILY_CREATE: "budget_family_create",
  BUDGET_FAMILY_JOIN: "budget_family_join",
  BUDGET_FAMILY_VIEW: "budget_family_view",
  BUDGET_FAMILY_INVITE: "budget_family_invite",
  BUDGET_FAMILY_SET: "budget_family_set",
  BUDGET_FAMILY_LEAVE: "budget_family_leave",
  BUDGET_FAMILY_RENAME: "budget_family_rename",
  BUDGET_FAMILY_CONTRIBUTE: "budget_family_contribute",
  BUDGET_FAMILY_BILLS: "budget_family_bills",
  BUDGET_FAMILY_TRANSFER: "budget_family_transfer",
  HOUSEHOLD_TRANSFER_PREFIX: "hh_xfer_",
  HOUSEHOLD_BILL_ASSIGN_PREFIX: "hh_bill_asgn_",
  HOUSEHOLD_BILL_ADD: "household_bill_add",
  HOUSEHOLD_BILL_LIST: "household_bill_list",
  BUDGET_REMINDERS_ON: "budget_reminders_on",
  BUDGET_REMINDERS_OFF: "budget_reminders_off",
  SELL_AIRTIME: "sell_airtime",
  PAYOUT_WALLET: "payout_wallet",
  PAYOUT_BANK: "payout_bank",
  AIRTIME_SENT: "airtime_sent",
  ONBOARDING_CONTINUE: "onboarding_continue",
  ONBOARDING_NEXT: "onboarding_next",
  ONBOARDING_TERMS: "onboarding_terms",
  ONBOARDING_PRIVACY: "onboarding_privacy",
  ACCOUNT_PERSONAL: "account_personal",
  ACCOUNT_BUSINESS: "account_business",
  OPEN_BUSINESS_ACCOUNT: "open_business_account",
  VERIFY_ACCOUNT: "verify_account",
  KYC_CONFIRM_YES: "kyc_confirm_yes",
  KYC_CONFIRM_NO: "kyc_confirm_no",
  CONFIRM_PAY: "confirm_pay",
  USE_MY_NUMBER: "use_my_number",
  COLLECT_PAYMENT: "collect_payment",
  COLLECT_NEW: "collect_new",
  COLLECT_HOME: "collect_home",
  COLLECT_CREATE: "collect_create",
  COLLECT_MY: "collect_my",
  COLLECT_POS: "collect_pos",
  COLLECT_KIND_ESTATE: "collect_kind_estate",
  COLLECT_KIND_CHURCH: "collect_kind_church",
  COLLECT_KIND_SCHOOL: "collect_kind_school",
  COLLECT_KIND_ASSOCIATION: "collect_kind_association",
  COLLECT_KIND_BUSINESS: "collect_kind_business",
  COLLECT_KIND_EVENT: "collect_kind_event",
  COLLECT_KIND_OTHER: "collect_kind_other",
  COLLECT_AMOUNT_FIXED: "collect_amount_fixed",
  COLLECT_AMOUNT_FLEXIBLE: "collect_amount_flexible",
  COLLECT_TARGET_SKIP: "collect_target_skip",
  COLLECT_FREQ_ONE_OFF: "collect_freq_one_off",
  COLLECT_FREQ_MONTHLY: "collect_freq_monthly",
  COLLECT_OPEN_PREFIX: "collect_open_",
  COLLECT_SHARE_PREFIX: "collect_share_",
  CIRCLES_MENU: "circles_menu",
  CIRCLE_CREATE: "circle_create",
  CIRCLE_JOIN: "circle_join",
  CIRCLE_MY: "circle_my",
  CIRCLE_TYPE_AJO: "circle_type_ajo",
  CIRCLE_TYPE_GOAL: "circle_type_goal",
  CIRCLE_TYPE_CONTRIBUTION: "circle_type_contribution",
  CIRCLE_FREQ_WEEKLY: "circle_freq_weekly",
  CIRCLE_FREQ_MONTHLY: "circle_freq_monthly",
  CIRCLE_FREQ_ONE_OFF: "circle_freq_one_off",
  CIRCLE_OPEN_PREFIX: "circle_open_",
  CIRCLE_SHARE_PREFIX: "circle_share_",
  CIRCLE_PAY_PREFIX: "circle_pay_",
  SELL_CRYPTO: "sell_crypto",
  CRYPTO_CONFIRM_YES: "crypto_confirm_yes",
  CRYPTO_CONFIRM_NO: "crypto_confirm_no",
  VOICE_CONFIRM_YES: "voice_confirm_yes",
  VOICE_CONFIRM_NO: "voice_confirm_no",
  SHIP_PARCEL: "ship_parcel",
  BOOK_FLIGHT: "book_flight",
  BUY_SUPERMARKET: "buy_supermarket",
  HOUSEHOLD_MENU: "household_menu",
  HOUSEHOLD_WALLET_MORE: "hh_wallet_more",
  HOUSEHOLD_VIEW_LEDGER: "household_view_ledger",
  HOUSEHOLD_EXPENSE_ADD: "household_expense_add",
  HOUSEHOLD_EXPENSE_EDIT: "household_expense_edit",
  HOUSEHOLD_EXPENSE_IGNORE: "household_expense_ignore",
  HOUSEHOLD_EXPENSE_TOGGLE_PRIVATE: "household_expense_toggle_private",
  HOUSEHOLD_EXPENSE_EDIT_AMOUNT: "household_expense_edit_amount",
  HOUSEHOLD_EXPENSE_EDIT_CATEGORY: "household_expense_edit_category",
} as const;

export const AMOUNT_BUTTON_PREFIX = "amount_";
export const BUDGET_AMOUNT_PREFIX = "budget_amt_";
export const DISCO_LIST_PREFIX = "disco_";
export const TELCO_LIST_PREFIX = "telco_";
export const DATA_PLAN_PREFIX = "data_plan_";
export const EDUCATION_EXAM_PREFIX = "edu_exam_";
export const EDUCATION_PLAN_PREFIX = "edu_plan_";
export const SELL_TELCO_PREFIX = "sell_telco_";
export const LANG_PREFIX = "lang_";
export const BANK_LIST_PREFIX = "bank_";
export const CRYPTO_NETWORK_PREFIX = "crypto_net_";
export const GIFT_CARD_BRAND_PREFIX = "gift_brand_";
export const GIFT_CARD_PLAN_PREFIX = "gift_plan_";
export const SHIP_SIZE_PREFIX = "ship_size_";
export const FLIGHT_ROUTE_PREFIX = "flight_route_";
export const FLIGHT_OFFER_PREFIX = "flight_offer_";
export const SUPERMARKET_ACTION_BROWSE = "sm_browse";
export const SUPERMARKET_ACTION_SEARCH = "sm_search";
export const SUPERMARKET_ACTION_CART = "sm_cart";
export const SUPERMARKET_ACTION_HELP = "sm_help";
export const SUPERMARKET_ACTION_BACK = "sm_back";
export const SUPERMARKET_CATEGORY_PREFIX = "sm_cat_";
export const SUPERMARKET_PRODUCT_PREFIX = "sm_prod_";
export const SUPERMARKET_QTY_PREFIX = "sm_qty_";
export const SUPERMARKET_PAGE_PREFIX = "sm_page_";
export const SUPERMARKET_CART_PAY = "sm_cart_pay";
export const SUPERMARKET_CART_ADD = "sm_cart_add";
export const SUPERMARKET_CART_CLEAR = "sm_cart_clear";
export const SUPERMARKET_VIEW_CART = "sm_view_cart";
export const SUPERMARKET_KEEP_SHOPPING = "sm_keep_shop";
export {
  PAYOUT_DESTINATION_BANK,
  PAYOUT_DESTINATION_SPEND,
} from "../constants/payout-destination.js";
