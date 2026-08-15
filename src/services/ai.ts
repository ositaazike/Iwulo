import { z } from "zod";
import { ConversationState } from "@prisma/client";
import { env } from "../config/env.js";
import { DISCOS, getDiscoById, type SessionContext } from "../constants/discos.js";
import { extractHouseholdNameFromUtterance, extractInviteCode } from "./household.js";

export const AI_INTENTS = [
  "buy_electricity",
  "fund_wallet",
  "collect_payment",
  "sell_crypto",
  "check_balance",
  "history",
  "help",
  "cancel",
  "confirm",
  "view_budget",
  "start_budget_coach",
  "view_spending",
  "log_expense",
  "view_ledger",
  "rename_household",
  "create_household",
  "join_household",
  "unknown",
] as const;

export type AiIntent = (typeof AI_INTENTS)[number];

export interface AiInterpretation {
  intent: AiIntent;
  discoId?: string;
  meterType?: "prepaid" | "postpaid";
  meterNumber?: string;
  amountNaira?: number;
  householdName?: string;
  confidence: number;
  reply?: string;
}

const aiResponseSchema = z.object({
  intent: z.enum(AI_INTENTS),
  discoId: z.string().nullable().optional(),
  meterType: z.enum(["prepaid", "postpaid"]).nullable().optional(),
  meterNumber: z.string().nullable().optional(),
  amountNaira: z.number().nullable().optional(),
  householdName: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1),
  reply: z.string().nullable().optional(),
});

const DISCO_ALIASES: Record<string, string> = {
  ikedc: "ikedc",
  ikeja: "ikedc",
  "ikeja electric": "ikedc",
  ibedc: "ibedc",
  ibadan: "ibedc",
  "ibadan electric": "ibedc",
  ekedc: "ekedc",
  eko: "ekedc",
  "eko electric": "ekedc",
  aedc: "aedc",
  abuja: "aedc",
  bedc: "bedc",
  benin: "bedc",
  eedc: "eedc",
  enugu: "eedc",
  jed: "jed",
  jos: "jed",
  kaedco: "kaedco",
  kaduna: "kaedco",
  kedco: "kedco",
  kano: "kedco",
  phed: "phed",
  "port harcourt": "phed",
  portharcourt: "phed",
  yedc: "yedc",
  yola: "yedc",
  nepa: "ikedc",
  phcn: "ikedc",
};

const VALID_DISCO_IDS = new Set(DISCOS.map((d) => d.id));

function normalizeDiscoId(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const key = raw.toLowerCase().trim();
  const mapped = DISCO_ALIASES[key] ?? key;
  return VALID_DISCO_IDS.has(mapped) ? mapped : undefined;
}

function normalizeInterpretation(raw: z.infer<typeof aiResponseSchema>): AiInterpretation {
  return {
    intent: raw.intent,
    discoId: normalizeDiscoId(raw.discoId),
    meterType: raw.meterType ?? undefined,
    meterNumber: raw.meterNumber?.replace(/\s/g, "") || undefined,
    amountNaira: raw.amountNaira ?? undefined,
    householdName: raw.householdName?.trim() || undefined,
    confidence: raw.confidence,
    reply: raw.reply ?? undefined,
  };
}

function buildSystemPrompt(state: ConversationState, context: SessionContext): string {
  const discoList = DISCOS.map((d) => `${d.id} (${d.name})`).join(", ");
  const contextSummary = [
    context.discoName && `DISCO: ${context.discoName}`,
    context.meterType && `Meter type: ${context.meterType}`,
    context.meterNumber && `Meter: ${context.meterNumber}`,
    context.amountKobo && `Amount: ₦${context.amountKobo / 100}`,
  ]
    .filter(Boolean)
    .join("; ");

  return `You are iwulo, a Nigerian WhatsApp payments assistant. Extract intent and slots from the user message.

Current conversation state: ${state}
${contextSummary ? `Known context: ${contextSummary}` : "No prior context."}

Supported intents: buy_electricity, fund_wallet, collect_payment, sell_crypto, check_balance, history, help, cancel, confirm, view_budget, start_budget_coach, view_spending, log_expense, view_ledger, rename_household, create_household, join_household, unknown.

DISCO ids (use exactly these): ${discoList}

Nigerian slang: "light", "NEPA", "token", "recharge" = buy_electricity. "Prepaid" = token meter. "Postpaid" = bill meter. "invoice", "collect", "receive payment", "QR" = collect_payment. "sell usdt", "sell crypto", "crypto to naira" = sell_crypto. "budget", "how am I doing", "my plan" = view_budget. "set budget", "budget coach", "help me budget" = start_budget_coach. "spending", "where did my money go", "money picture" = view_spending. "log expense", "I spent", "paid for" = log_expense. "ledger", "family expenses", "household spend" = view_ledger. "rename family", "call it Azike Family", "change household name to X" = rename_household (put X in householdName). "create a family", "start a household" = create_household. "join family", "join CODE", bare 6-char invite code = join_household.

When intent is rename_household or create_household, always fill householdName if the user gave one.
When intent is join_household, put the invite code in householdName.

Rules:
- Never invent meter numbers. Only extract numbers explicitly in the message.
- amountNaira is in Naira (e.g. 5000 for ₦5,000). "5k" = 5000.
- If user wants to buy electricity, intent = buy_electricity even if details are partial.
- confidence 0.0-1.0. Below 0.7: include a short reply asking for missing info.
- Do not mention payments or processing — only extract data.

Respond with JSON only:
{"intent":"...","discoId":null,"meterType":null,"meterNumber":null,"amountNaira":null,"householdName":null,"confidence":0.9,"reply":null}`;
}

export function ruleBasedInterpret(
  text: string,
  state: ConversationState,
  context: SessionContext
): AiInterpretation {
  const lower = text.toLowerCase().trim();

  if (/^(cancel|stop|abort|nevermind|never mind|quit|exit)$/i.test(lower)) {
    return { intent: "cancel", confidence: 0.95 };
  }
  if (/^(yes|confirm|ok|okay|proceed|continue)$/i.test(lower) && state !== ConversationState.IDLE) {
    return { intent: "confirm", confidence: 0.9 };
  }
  if (/\b(balance|wallet balance|how much do i have)\b/i.test(lower)) {
    return { intent: "check_balance", confidence: 0.9 };
  }
  if (/\b(fund|top up|topup|add money|deposit)\b.*\b(wallet)?\b/i.test(lower) || lower === "fund wallet") {
    return { intent: "fund_wallet", confidence: 0.85 };
  }
  const isCollectIntent =
    /\b(invoice|collect payment|collect|receive payment|payment link|qr code|receive money|generate invoice)\b/i.test(
      lower
    );
  if (isCollectIntent) {
    let collectAmount: number | undefined;
    const amountPatterns = [
      /(?:₦|ngn|n)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:k|thousand)?/i,
      /\b([\d,]+)\s*(?:k|thousand)\b/i,
      /\b(?:invoice|collect|receive)\s*(?:for|of)?\s*(?:₦|ngn|n)?\s*([\d,]+)/i,
    ];
    for (const pattern of amountPatterns) {
      const m = lower.match(pattern);
      if (m) {
        let val = parseFloat(m[1].replace(/,/g, ""));
        if (/k|thousand/.test(m[0]) && val < 1000) val *= 1000;
        if (val >= 100) {
          collectAmount = val;
          break;
        }
      }
    }
    return {
      intent: "collect_payment",
      amountNaira: collectAmount,
      confidence: collectAmount ? 0.9 : 0.85,
    };
  }
  if (
    /\b(sell crypto|sell usdt|convert crypto|crypto to naira|convert usdt|off.?ramp)\b/i.test(
      lower
    )
  ) {
    let usdtAmount: number | undefined;
    const usdtMatch = lower.match(/\b([\d]+(?:\.\d+)?)\s*usdt\b/i);
    if (usdtMatch) {
      usdtAmount = parseFloat(usdtMatch[1]);
    }
    return {
      intent: "sell_crypto",
      amountNaira: usdtAmount,
      confidence: usdtAmount ? 0.9 : 0.85,
    };
  }
  if (/\b(history|transactions|receipt|last token|previous purchase)\b/i.test(lower)) {
    return { intent: "history", confidence: 0.85 };
  }
  if (/^(help|\?|how does this work|how to buy)$/i.test(lower)) {
    return { intent: "help", confidence: 0.9 };
  }
  if (
    /\b(budget coach|set (a )?budget|help me budget|make (a )?budget|plan my money)\b/i.test(
      lower
    )
  ) {
    return { intent: "start_budget_coach", confidence: 0.9 };
  }
  if (
    /\b(view budget|my budget|how am i doing|budget status|show (my )?budget)\b/i.test(lower)
  ) {
    return { intent: "view_budget", confidence: 0.88 };
  }
  if (
    /\b(my spending|where did (my )?money go|money picture|spending (summary|report)|how much (have i|did i) spend)\b/i.test(
      lower
    )
  ) {
    return { intent: "view_spending", confidence: 0.88 };
  }
  if (/\b(view ledger|family (ledger|expenses)|household (ledger|spend|expenses))\b/i.test(lower)) {
    return { intent: "view_ledger", confidence: 0.88 };
  }
  if (/^\s*log\b/i.test(lower) || /\b(log expense|log spending)\b/i.test(lower)) {
    return { intent: "log_expense", confidence: 0.85 };
  }
  if (
    /\b(rename|change|update)\b.*\b(family|household|group|home)\b/i.test(lower) ||
    /\b(call|name)\s+(it|us|this|the\s+family)\b/i.test(lower) ||
    /\brename\s+it\s+to\b/i.test(lower)
  ) {
    const householdName = extractHouseholdNameFromUtterance(text) ?? undefined;
    return { intent: "rename_household", householdName, confidence: householdName ? 0.92 : 0.8 };
  }
  if (
    /\b(create|start|make)\b.*\b(family|household|group)\b/i.test(lower) ||
    /\bnew\s+family\b/i.test(lower)
  ) {
    const householdName = extractHouseholdNameFromUtterance(text) ?? undefined;
    return { intent: "create_household", householdName, confidence: 0.85 };
  }
  {
    const code = extractInviteCode(text);
    if (code || /\bjoin\b.*\b(family|household|group)\b/i.test(lower)) {
      return {
        intent: "join_household",
        householdName: code ?? undefined,
        confidence: code ? 0.95 : 0.8,
      };
    }
  }

  const meterMatch = text.match(/\b(\d{10,15})\b/);
  const meterNumber = meterMatch?.[1];

  let amountNaira: number | undefined;
  const amountPatterns = [
    /(?:₦|ngn|n)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:k|thousand)?/i,
    /\b([\d,]+)\s*(?:k|thousand)\b/i,
    /\b(?:buy|pay|recharge|purchase|get)\s*(?:₦|ngn|n)?\s*([\d,]+)/i,
    /\bfor\s*(?:₦|ngn|n)?\s*([\d,]+)/i,
  ];
  for (const pattern of amountPatterns) {
    const m = lower.match(pattern);
    if (m) {
      let val = parseFloat(m[1].replace(/,/g, ""));
      if (/k|thousand/.test(m[0]) && val < 1000) val *= 1000;
      if (val >= 100) {
        amountNaira = val;
        break;
      }
    }
  }

  let discoId: string | undefined;
  for (const [alias, id] of Object.entries(DISCO_ALIASES)) {
    if (lower.includes(alias)) {
      discoId = id;
      break;
    }
  }

  let meterType: "prepaid" | "postpaid" | undefined;
  if (/\bprepaid\b|\btoken\b|\bpre-paid\b/i.test(lower)) meterType = "prepaid";
  if (/\bpostpaid\b|\bbill\b|\bpost-paid\b/i.test(lower)) meterType = "postpaid";
  if (!meterType && /\b(token|recharge|load|light)\b/i.test(lower)) meterType = "prepaid";

  const isBuyIntent =
    /\b(buy|purchase|pay|recharge|token|light|nepa|electric|electricity|power)\b/i.test(
      lower
    ) ||
    (!!meterNumber && !!amountNaira) ||
    (!!discoId && !!meterNumber);

  if (isBuyIntent) {
    const slots = [discoId ?? context.discoId, meterType ?? context.meterType, meterNumber, amountNaira].filter(
      (s) => s !== undefined && s !== null
    ).length;
    return {
      intent: "buy_electricity",
      discoId: discoId ?? context.discoId,
      meterType: meterType ?? context.meterType,
      meterNumber: meterNumber ?? context.meterNumber,
      amountNaira: amountNaira ?? (context.amountKobo ? context.amountKobo / 100 : undefined),
      confidence: slots >= 3 ? 0.85 : slots >= 1 ? 0.75 : 0.6,
    };
  }

  if (state === ConversationState.ENTER_METER && meterNumber) {
    return { intent: "buy_electricity", meterNumber, confidence: 0.9 };
  }
  if (state === ConversationState.COLLECT_ENTER_AMOUNT && amountNaira) {
    return { intent: "collect_payment", amountNaira, confidence: 0.9 };
  }
  if (state === ConversationState.ENTER_AMOUNT && amountNaira) {
    return { intent: "buy_electricity", amountNaira, confidence: 0.9 };
  }
  if (state === ConversationState.SELECT_DISCO && discoId) {
    return { intent: "buy_electricity", discoId, confidence: 0.85 };
  }
  if (state === ConversationState.SELECT_METER_TYPE && meterType) {
    return { intent: "buy_electricity", meterType, confidence: 0.85 };
  }

  return { intent: "unknown", confidence: 0.3 };
}

async function openAiInterpret(
  text: string,
  state: ConversationState,
  context: SessionContext
): Promise<AiInterpretation | null> {
  if (!env.OPENAI_API_KEY) return null;

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: buildSystemPrompt(state, context) },
          { role: "user", content: text },
        ],
      }),
    });

    if (!res.ok) {
      console.error("OpenAI API error:", res.status, await res.text());
      return null;
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return parseLlmJson(data.choices?.[0]?.message?.content);
  } catch (err) {
    console.error("OpenAI interpret failed:", err);
    return null;
  }
}

async function geminiInterpret(
  text: string,
  state: ConversationState,
  context: SessionContext
): Promise<AiInterpretation | null> {
  if (!env.GEMINI_API_KEY) return null;

  const model = env.GEMINI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemPrompt(state, context) }],
        },
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      console.error("Gemini API error:", res.status, await res.text());
      return null;
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
    return parseLlmJson(content);
  } catch (err) {
    console.error("Gemini interpret failed:", err);
    return null;
  }
}

function parseLlmJson(content?: string): AiInterpretation | null {
  if (!content) return null;

  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    const parsed = aiResponseSchema.safeParse(JSON.parse(jsonMatch?.[0] ?? content));
    if (!parsed.success) {
      console.error("Invalid AI response:", parsed.error.message);
      return null;
    }
    return normalizeInterpretation(parsed.data);
  } catch (err) {
    console.error("Failed to parse LLM JSON:", err);
    return null;
  }
}

async function llmInterpret(
  text: string,
  state: ConversationState,
  context: SessionContext
): Promise<AiInterpretation | null> {
  const provider = env.AI_PROVIDER;

  if (provider === "gemini") {
    return geminiInterpret(text, state, context);
  }
  if (provider === "openai") {
    return openAiInterpret(text, state, context);
  }

  // auto: prefer Gemini if key is set, otherwise OpenAI
  if (env.GEMINI_API_KEY) {
    const result = await geminiInterpret(text, state, context);
    if (result) return result;
  }
  if (env.OPENAI_API_KEY) {
    return openAiInterpret(text, state, context);
  }
  return null;
}

export async function interpretMessage(
  text: string,
  state: ConversationState,
  context: SessionContext
): Promise<AiInterpretation> {
  if (!env.AI_ENABLED) {
    return ruleBasedInterpret(text, state, context);
  }

  const llmResult = await llmInterpret(text, state, context);
  const ruleResult = ruleBasedInterpret(text, state, context);

  if (!llmResult) return ruleResult;

  if (llmResult.confidence >= ruleResult.confidence) {
    return llmResult;
  }

  return {
    ...llmResult,
    discoId: llmResult.discoId ?? ruleResult.discoId,
    meterType: llmResult.meterType ?? ruleResult.meterType,
    meterNumber: llmResult.meterNumber ?? ruleResult.meterNumber,
    amountNaira: llmResult.amountNaira ?? ruleResult.amountNaira,
    householdName: llmResult.householdName ?? ruleResult.householdName,
    confidence: Math.max(llmResult.confidence, ruleResult.confidence),
  };
}

export function mergeContextFromAi(
  context: SessionContext,
  ai: AiInterpretation
): SessionContext {
  const merged = { ...context };

  if (ai.discoId) {
    const disco = getDiscoById(ai.discoId);
    if (disco) {
      merged.discoId = disco.id;
      merged.serviceId = disco.serviceId;
      merged.discoName = disco.name;
    }
  }
  if (ai.meterType) merged.meterType = ai.meterType;
  if (ai.meterNumber) merged.meterNumber = ai.meterNumber;
  if (ai.amountNaira && ai.amountNaira >= 100) {
    merged.amountKobo = Math.round(ai.amountNaira * 100);
  }

  return merged;
}
