import type { Language } from "./types.js";
import { getUserLanguage, t } from "./translate.js";
import { inferLanguageFromMessage } from "./detect.js";

export { LANGUAGES, DEFAULT_LANGUAGE, isLanguage, type Language } from "./types.js";
export type { MessageKey } from "./messages.js";

export { getUserLanguage, t } from "./translate.js";
/** Keywords that trigger menu actions across languages */
export const INTENT_KEYWORDS: Record<string, string[]> = {
  buy: [
    "buy",
    "electric",
    "light",
    "ra iná",
    "ra ina",
    "zụta",
    "zuta",
    "ọkụ",
    "oku",
    "sayi wuta",
    "buy light",
  ],
  airtime: ["airtime", "recharge", "top up", "topup", "fi airtime", "tinye airtime"],
  data: ["data bundle", "data plan", "buy data", "data subscription", "internet"],
  education: [
    "waec",
    "jamb",
    "exam pin",
    "exam",
    "result checker",
    "registration pin",
    "buy waec",
    "buy jamb",
  ],
  gift_card: [
    "gift card",
    "giftcard",
    "itunes",
    "google play",
    "steam card",
    "netflix card",
    "amazon card",
    "playstation",
    "xbox card",
    "spotify card",
    "buy gift",
  ],
  sell_airtime: [
    "sell airtime",
    "airtime to cash",
    "convert airtime",
    "share and sell",
    "share & sell",
    "sell mtn",
    "cash out airtime",
  ],
  collect: [
    "collect",
    "collect payment",
    "receive payment",
    "invoice",
    "generate invoice",
    "qr code",
    "payment link",
    "receive money",
  ],
  sell_crypto: [
    "sell crypto",
    "sell usdt",
    "convert crypto",
    "crypto to naira",
    "convert usdt",
    "off ramp",
    "offramp",
  ],
  ship_parcel: [
    "ship parcel",
    "send parcel",
    "send package",
    "deliver package",
    "courier",
    "logistics",
    "gigl",
    "kwik",
    "pickup",
  ],
  book_flight: [
    "book flight",
    "flight",
    "fly",
    "air ticket",
    "plane ticket",
    "lagos abuja",
    "domestic flight",
    "air peace",
  ],
  balance: ["balance", "wo iye", "le ego", "duba kudi", "check balance"],
  fund: ["fund", "fi owó", "fi owo", "tinye ego", "cika wallet", "fund wallet"],
  history: ["history", "ìtàn", "itan", "akụkọ", "akuko", "tarihi"],
  spending: [
    "spending",
    "my spending",
    "this month",
    "utility spend",
    "monthly spend",
    "summary",
    "na me i spend",
  ],
  budget: [
    "budget",
    "budget planner",
    "plan budget",
    "my budget",
    "monthly budget",
    "how much left",
    "budget left",
  ],
  pay: ["pay", "pay bill", "pay a bill", "bills", "make payment"],
  plan: ["plan", "plan money", "money plan", "plan my money"],
  track: ["track", "track spending", "track money", "where did my money go"],
  verify: ["verify", "verify account", "kyc", "bvn", "link bank", "verify bvn"],
  help: ["help", "ìrànlọ́wọ́", "iranlowo", "enyemaka", "taimako"],
  cancel: ["cancel", "fagilé", "fagile", "kagbuo", "soke"],
  language: ["language", "lang", "èdè", "ede", "asụsụ", "asusu", "harshe", "change language"],
  main_menu: ["main menu", "menu", "start over", "restart", "home", "padà", "padà sí", "main"],
  more: ["more options", "more option", "awọn yòókù"],
  support: ["support", "help me", "taimako", "enyemaka", "ìrànlọ́wọ́"],
  login: ["login", "log in", "sign in", "signin"],
  signup: [
    "sign up",
    "signup",
    "register",
    "get started",
    "start iwulo",
  ],
  open_business: [
    "open business",
    "business account",
    "merchant account",
    "open merchant",
    "become a merchant",
  ],
  services: [
    "services",
    "buy services",
    "service",
    "àwọn iṣẹ́",
    "awọn ise",
    "ọrụ",
    "oru",
    "sabis",
    "buy service",
  ],
};

export function inputMatchesIntent(input: string, intent: keyof typeof INTENT_KEYWORDS): boolean {
  const normalized = input.toLowerCase().trim().replace(/_/g, " ");
  if (intent === "airtime" && matchesIntentKeywords(normalized, "sell_airtime")) {
    return false;
  }
  return matchesIntentKeywords(normalized, intent);
}

function matchesIntentKeywords(
  normalized: string,
  intent: keyof typeof INTENT_KEYWORDS
): boolean {
  return INTENT_KEYWORDS[intent].some((kw) => normalized.includes(kw));
}

export function detectLanguageFromText(text: string): Language | null {
  return inferLanguageFromMessage(text);
}

export {
  inferLanguageFromMessage,
  inferLanguageFromIntentKeywords,
  resolveMessageLanguage,
  parseLanguageCode,
} from "./detect.js";

export { syncLanguageFromMessage, previewLanguage, type LanguageSyncResult } from "./sync.js";

export function meterAction(lang: Language, meterType: "prepaid" | "postpaid"): string {
  if (meterType === "prepaid") {
    return lang === "yo" ? "ra" : lang === "ig" ? "zụta" : lang === "ha" ? "sayi" : "buy";
  }
  return lang === "yo" ? "san" : lang === "ig" ? "kwụọ" : lang === "ha" ? "biya" : "pay";
}

export function formatAddressLine(lang: Language, address?: string): string {
  if (!address) return "";
  return `\n${t(lang, "address")}: ${address}\n`;
}

export function failedVendType(lang: Language, meterType: "prepaid" | "postpaid"): string {
  return meterType === "prepaid"
    ? lang === "yo"
      ? "àmì iná"
      : lang === "ig"
        ? "token ọkụ"
        : lang === "ha"
          ? "alamar wuta"
          : "token"
    : lang === "yo"
      ? "ìsanwó bílì"
      : lang === "ig"
        ? "ịkwụ ụgwọ bill"
        : lang === "ha"
          ? "biyan bill"
          : "bill payment";
}

export function formatUnitsLine(units?: string): string {
  return units ? `\nUnits: ${units}\n` : "";
}
