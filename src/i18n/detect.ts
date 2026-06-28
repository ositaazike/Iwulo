import type { Language } from "./types.js";
import { DEFAULT_LANGUAGE, isLanguage } from "./types.js";

/** Conversational markers per language (weighted). */
const MARKERS: Record<Exclude<Language, "en">, Array<{ pattern: RegExp; weight: number }>> = {
  yo: [
    { pattern: /[ẹọàèíọ́ụ̀́ṣẸỌÀÈÍỌÚ]/, weight: 3 },
    { pattern: /\b(jọwọ|jowo|bawo|mo fe|mo fẹ́|ra iná|ra ina|sanwo|fagilé|fagile|owó|owo|dúró|duro|ṣeun|eku|kilode|e kaaro|e káàbọ)\b/i, weight: 4 },
    { pattern: /\b(ni|si|fun|pe|ko|ti|wa|mi|mo|o se|e je|e jẹ)\b/i, weight: 1 },
    { pattern: /\b(iná|ina|àmì|ami|ìtàn|itan|ìrànlọ́wọ́|iranlowo)\b/i, weight: 3 },
  ],
  ig: [
    { pattern: /[ịọụẸỊỌỤ]/, weight: 3 },
    { pattern: /\b(biko|kedu|nọọ|noo|daalụ|daalu|zụta|zuta|ọkụ|oku|kwụọ|kwuo|kagbuo|tinye|ego|enyemaka)\b/i, weight: 4 },
    { pattern: /\b(m ga|a chọrọ|achọrọ|bịa|nke|na|ga|ka m)\b/i, weight: 1 },
    { pattern: /\b(akụkọ|akuko|ịkwụ|ikwu|ụgwọ|ugwo)\b/i, weight: 3 },
  ],
  ha: [
    { pattern: /\b(sannu|ina son|ina so|don allah|na gode|lafiya|kuɗi|kudi|sayi|biya|soke|cika|taimako|duba|wuta|lantarki)\b/i, weight: 4 },
    { pattern: /\b(na|da|za|za a|don|kai|ke|mu|su|shi|ta)\b/i, weight: 1 },
    { pattern: /\b(banki|asusu|harshe|canja)\b/i, weight: 2 },
  ],
  pcm: [
    { pattern: /\b(abeg|dey|don|na|wan|fit|sharp|wahala|how far|wetin|no dey|make i|i wan|i go|e dey|no wahala|sabi|comot|carry go)\b/i, weight: 4 },
    { pattern: /\b(buy light|no correct|don land|don work|don cancel)\b/i, weight: 3 },
    { pattern: /\b(naija|pidgin)\b/i, weight: 5 },
  ],
};

const EN_MARKERS: Array<{ pattern: RegExp; weight: number }> = [
  { pattern: /\b(please|want|would like|buy|pay|help|balance|wallet|electricity|meter|thank you|thanks)\b/i, weight: 2 },
  { pattern: /\b(the|and|your|my|what|how|can i|i want|i need)\b/i, weight: 1 },
];

/** Explicit language name mentions */
const EXPLICIT: Array<{ pattern: RegExp; lang: Language }> = [
  { pattern: /\b(yoruba|yorùbá|ede yoruba|èdè yoruba)\b/i, lang: "yo" },
  { pattern: /\b(igbo|asusu igbo|asụsụ igbo)\b/i, lang: "ig" },
  { pattern: /\b(hausa|harshen hausa)\b/i, lang: "ha" },
  { pattern: /\b(pidgin|naija|broken english)\b/i, lang: "pcm" },
  { pattern: /\b(english)\b/i, lang: "en" },
];

/** Skip auto-detect for numeric / structural inputs */
function shouldSkipDetection(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0) return true;
  if (/^lang_[a-z]+$/.test(trimmed)) return true;
  if (/^(buy_|check_|fund_|disco_|amount_|meter_|pay_|confirm|cancel)/.test(trimmed)) return true;
  if (/^\d{6,}$/.test(trimmed.replace(/\s/g, ""))) return true;
  if (/^₦?\s*[\d,]+(\.\d+)?$/.test(trimmed)) return true;
  return false;
}

function scoreLanguage(text: string): Record<Language, number> {
  const scores: Record<Language, number> = { en: 0, yo: 0, ig: 0, ha: 0, pcm: 0 };

  for (const { pattern, lang } of EXPLICIT) {
    if (pattern.test(text)) scores[lang] += 10;
  }

  for (const [lang, markers] of Object.entries(MARKERS) as Array<
    [Exclude<Language, "en">, typeof MARKERS.yo]
  >) {
    for (const { pattern, weight } of markers) {
      if (pattern.test(text)) scores[lang] += weight;
    }
  }

  for (const { pattern, weight } of EN_MARKERS) {
    if (pattern.test(text)) scores.en += weight;
  }

  return scores;
}

const MIN_SCORE = 2;
const MIN_MARGIN = 1;

/**
 * Infer language from free-text message content.
 * Returns null when confidence is too low (keep current language).
 */
export function inferLanguageFromMessage(text: string): Language | null {
  if (shouldSkipDetection(text)) return null;

  const scores = scoreLanguage(text);
  const ranked = (Object.entries(scores) as Array<[Language, number]>).sort(
    (a, b) => b[1] - a[1]
  );

  const [bestLang, bestScore] = ranked[0];
  const [, secondScore] = ranked[1];

  if (bestScore < MIN_SCORE) return null;
  if (bestScore - secondScore < MIN_MARGIN && bestScore < 4) return null;

  return bestLang;
}

/** @deprecated use inferLanguageFromMessage */
export function detectLanguageFromText(text: string): Language | null {
  return inferLanguageFromMessage(text);
}

export function inferLanguageFromIntentKeywords(text: string): Language | null {
  const lower = text.toLowerCase();
  const intentLangMap: Array<{ keywords: string[]; lang: Language }> = [
    { keywords: ["ra iná", "ra ina", "jowo", "jọwọ", "fagilé", "fagile", "wo iye", "fi owó", "fi owo"], lang: "yo" },
    { keywords: ["zụta", "zuta", "ọkụ", "oku", "biko", "kagbuo", "tinye ego", "le ego", "enyemaka"], lang: "ig" },
    { keywords: ["sayi wuta", "duba kudi", "cika wallet", "soke", "taimako", "sannu"], lang: "ha" },
    { keywords: ["abeg", "buy light", "how far", "i wan", "no correct", "don land"], lang: "pcm" },
  ];

  for (const { keywords, lang } of intentLangMap) {
    if (keywords.some((kw) => lower.includes(kw))) return lang;
  }
  return null;
}

export function resolveMessageLanguage(
  text: string,
  current: Language
): Language | null {
  const fromContent = inferLanguageFromMessage(text);
  if (fromContent && fromContent !== current) return fromContent;

  const fromIntent = inferLanguageFromIntentKeywords(text);
  if (fromIntent && fromIntent !== current) return fromIntent;

  return null;
}

export function parseLanguageCode(value: string): Language | null {
  if (value.startsWith("lang_")) {
    const code = value.slice(5);
    return isLanguage(code) ? code : null;
  }
  return isLanguage(value) ? value : null;
}
