import { env } from "../config/env.js";

/**
 * Result of parsing a piece of free-text (typed or forwarded from WhatsApp)
 * into a household expense candidate. `confidence` is a rough 0..1 score
 * that lets the router decide whether to escalate to an LLM.
 */
export interface ParsedExpense {
  amountKobo: number;
  category: string;
  merchant?: string;
  note?: string;
  confidence: number;
}

const CATEGORY_KEYWORDS: Array<{ category: string; patterns: RegExp[] }> = [
  {
    category: "Groceries",
    patterns: [
      /\b(groceries?|grocery|foodstuff|shoprite|spar|market|provisions?|supermarket)\b/i,
    ],
  },
  {
    category: "Electricity",
    patterns: [/\b(electricity|nepa|phcn|prepaid|light|units?|token)\b/i],
  },
  {
    category: "Airtime & Data",
    patterns: [
      /\b(airtime|recharge|data|bundle|mtn|glo|airtel|9mobile|etisalat)\b/i,
    ],
  },
  {
    category: "Transport",
    patterns: [
      /\b(uber|bolt|taxi|okada|keke|bus|transport|fare|fuel|petrol|diesel)\b/i,
    ],
  },
  {
    category: "Food",
    patterns: [
      /\b(food|chow|restaurant|lunch|dinner|breakfast|jollof|suya|mama\s?put|chicken|amala|eba)\b/i,
    ],
  },
  {
    category: "Education",
    patterns: [/\b(school|tuition|fees?|books?|jamb|waec|neco|exam)\b/i],
  },
  { category: "Rent", patterns: [/\brent\b/i] },
  {
    category: "Health",
    patterns: [/\b(hospital|pharmacy|drugs?|clinic|medicine|health)\b/i],
  },
  { category: "Utilities", patterns: [/\b(water|gas|internet|wifi|dstv|gotv|startimes)\b/i] },
  { category: "Shopping", patterns: [/\b(clothes|shirt|shoes|dress|salon|hair|barber)\b/i] },
];

const EXPENSE_VERBS =
  /\b(paid|spent|bought|cost|charged|debited|sent|transferred|purchased|invoiced|log|logged|for)\b/i;

/**
 * Heuristic keyword-based classifier. Returns null when no rule fires.
 */
function classify(text: string): string | null {
  for (const { category, patterns } of CATEGORY_KEYWORDS) {
    if (patterns.some((p) => p.test(text))) return category;
  }
  return null;
}

/**
 * Extract a naira amount from free text. Handles:
 *   - `₦38,500` / `NGN 38500` / `N38.5k` / `38500`
 *   - `25k` (thousand), `1.5m` / `1.5M` (million)
 * Returns the amount in kobo, or null when no plausible amount is found.
 */
function extractAmountKobo(text: string): number | null {
  const match = text.match(
    /(?:₦|ngn|naira|n)?\s*([0-9]{1,3}(?:[.,][0-9]{3})*(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)\s*([km])?\b/i
  );
  if (!match) return null;

  const numericRaw = match[1].replace(/,/g, "");
  let value = Number.parseFloat(numericRaw);
  if (!Number.isFinite(value) || value <= 0) return null;

  const suffix = match[2]?.toLowerCase();
  if (suffix === "k") value *= 1_000;
  else if (suffix === "m") value *= 1_000_000;

  if (value < 10) return null;
  return Math.round(value * 100);
}

/**
 * Best-effort extraction of a merchant / vendor mention. Looks for
 * `at <Name>` or `from <Name>` fragments.
 */
function extractMerchant(text: string): string | undefined {
  const match = text.match(/\b(?:at|from|@)\s+([A-Z][\w'&.-]*(?:\s+[A-Z][\w'&.-]*){0,3})/);
  return match?.[1]?.trim();
}

/**
 * Deterministic parse pass. Returns null when we can't even find a plausible
 * amount. Callers may then choose to hand off to `llmParseExpense`.
 */
export function ruleBasedParseExpense(rawText: string): ParsedExpense | null {
  const text = rawText.trim();
  if (!text) return null;

  const amountKobo = extractAmountKobo(text);
  if (!amountKobo) return null;

  const category = classify(text);
  const merchant = extractMerchant(text);
  const hasExpenseVerb = EXPENSE_VERBS.test(text);

  let confidence = 0.5;
  if (category) confidence += 0.25;
  if (hasExpenseVerb) confidence += 0.15;
  if (merchant) confidence += 0.1;
  confidence = Math.min(1, confidence);

  return {
    amountKobo,
    category: category ?? "Uncategorized",
    merchant,
    note: text.length <= 140 ? text : `${text.slice(0, 137)}...`,
    confidence,
  };
}

const LLM_SYSTEM_PROMPT = `You extract Nigerian household expense details from a short WhatsApp message.

Return a strict JSON object with keys:
  amountKobo (integer, naira × 100),
  category (one of: Groceries, Electricity, Airtime & Data, Transport, Food, Education, Rent, Health, Utilities, Shopping, Uncategorized),
  merchant (short store or vendor name, or null),
  note (short human-readable note, ≤120 chars).

Only respond with JSON. If the message is not an expense, respond with {"amountKobo":0,"category":"Uncategorized","merchant":null,"note":null}.`;

async function llmParseExpense(text: string): Promise<ParsedExpense | null> {
  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: LLM_SYSTEM_PROMPT },
          { role: "user", content: text },
        ],
      }),
    });

    if (!res.ok) {
      console.error("Expense parser LLM error:", res.status, await res.text());
      return null;
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) return null;

    const parsed = JSON.parse(raw) as {
      amountKobo?: number;
      category?: string;
      merchant?: string | null;
      note?: string | null;
    };
    if (!parsed.amountKobo || parsed.amountKobo < 100) return null;

    return {
      amountKobo: Math.round(parsed.amountKobo),
      category: parsed.category?.trim() || "Uncategorized",
      merchant: parsed.merchant?.trim() || undefined,
      note: parsed.note?.trim() || undefined,
      confidence: 0.9,
    };
  } catch (err) {
    console.error("Expense parser LLM failed:", err);
    return null;
  }
}

/**
 * Parse an expense from free text. Rule-based first; falls back to an LLM
 * when the rule pass is missing (no amount) or low-confidence and an
 * `OPENAI_API_KEY` is configured.
 */
export async function parseExpense(rawText: string): Promise<ParsedExpense | null> {
  const rule = ruleBasedParseExpense(rawText);
  if (rule && rule.confidence >= 0.5) return rule;

  const llm = await llmParseExpense(rawText);
  if (llm) return llm;
  return rule;
}
