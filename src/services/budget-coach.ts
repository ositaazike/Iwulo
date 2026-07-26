import type { BudgetTier } from "@prisma/client";
import { env } from "../config/env.js";
import { splitIncome502020 } from "../constants/budget.js";
import { formatNaira } from "../utils/helpers.js";

export type BudgetCoachScope = "personal" | "household";

export interface BudgetCoachIntake {
  incomeKobo: number;
  goal: string;
  fixedCosts: string;
  notes?: string;
  scope: BudgetCoachScope;
  householdName?: string;
  recentExpenseSummary?: string;
  monthLabel: string;
}

export interface BudgetCoachProposal {
  needsKobo: number;
  wantsKobo: number;
  savingsKobo: number;
  tier: BudgetTier;
  rationale: string;
  usedLlm: boolean;
}

const LLM_SYSTEM_PROMPT = `You are iwulo's family finance coach for Nigerian households on WhatsApp.

Given monthly income (kobo = naira × 100) and the user's situation, propose a monthly budget split into three envelopes:
  needs — rent, food staples, transport, bills, school, health
  wants — dining out, shopping, fun
  savings — pay-yourself-first

Rules:
- needsKobo + wantsKobo + savingsKobo must equal incomeKobo (integer kobo; fix rounding on savings)
- All amounts ≥ 0; needsKobo ≤ incomeKobo
- Prefer higher savings when the goal is emergency fund or saving; prefer leaner wants when cutting overspend
- Respect large fixed costs inside needs when mentioned
- Write rationale in plain English (or Pidgin if the user wrote in Pidgin), 2–3 short sentences, personal to THEIR answers — no jargon like "50/30/20" or "zero-based"

Respond with strict JSON only:
{
  "needsKobo": number,
  "wantsKobo": number,
  "savingsKobo": number,
  "rationale": string
}`;

/** Rebalance so envelopes sum exactly to income (prefer adjusting savings, then wants). */
export function normalizeProposal(
  incomeKobo: number,
  needsKobo: number,
  wantsKobo: number,
  savingsKobo: number
): Pick<BudgetCoachProposal, "needsKobo" | "wantsKobo" | "savingsKobo"> {
  const income = Math.max(0, Math.round(incomeKobo));
  let needs = Math.max(0, Math.round(needsKobo));
  let wants = Math.max(0, Math.round(wantsKobo));
  let savings = Math.max(0, Math.round(savingsKobo));

  if (needs > income) needs = income;
  wants = Math.min(wants, Math.max(0, income - needs));
  savings = Math.max(0, income - needs - wants);

  return { needsKobo: needs, wantsKobo: wants, savingsKobo: savings };
}

export function fallbackProposal(intake: BudgetCoachIntake): BudgetCoachProposal {
  const split = splitIncome502020(intake.incomeKobo);
  const normalized = normalizeProposal(
    intake.incomeKobo,
    split.needsKobo,
    split.wantsKobo,
    split.savingsKobo
  );

  const who =
    intake.scope === "household"
      ? intake.householdName
        ? `your household (*${intake.householdName}*)`
        : "your household"
      : "you";

  const goalBit = intake.goal.trim()
    ? ` With your goal (*${intake.goal.trim()}*), `
    : " ";

  const fixedBit = intake.fixedCosts.trim()
    ? `I kept room in *Needs* for fixed costs like ${intake.fixedCosts.trim()}. `
    : "";

  return {
    ...normalized,
    tier: "FLEX_502020",
    usedLlm: false,
    rationale: `Here's a starter plan for ${who} this ${intake.monthLabel}.${goalBit}I split ${formatNaira(intake.incomeKobo)} across needs, wants, and savings.${fixedBit}You can tweak any envelope before saving.`,
  };
}

function parseLlmProposal(
  raw: string,
  incomeKobo: number
): Omit<BudgetCoachProposal, "tier" | "usedLlm"> | null {
  try {
    const parsed = JSON.parse(raw) as {
      needsKobo?: number;
      wantsKobo?: number;
      savingsKobo?: number;
      rationale?: string;
    };
    if (
      typeof parsed.needsKobo !== "number" ||
      typeof parsed.wantsKobo !== "number" ||
      typeof parsed.savingsKobo !== "number"
    ) {
      return null;
    }
    const normalized = normalizeProposal(
      incomeKobo,
      parsed.needsKobo,
      parsed.wantsKobo,
      parsed.savingsKobo
    );
    const rationale =
      typeof parsed.rationale === "string" && parsed.rationale.trim()
        ? parsed.rationale.trim().slice(0, 500)
        : "Here's a plan based on what you shared.";
    return { ...normalized, rationale };
  } catch {
    return null;
  }
}

async function llmPropose(intake: BudgetCoachIntake): Promise<BudgetCoachProposal | null> {
  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey || !env.AI_ENABLED) return null;

  const userPayload = {
    monthLabel: intake.monthLabel,
    scope: intake.scope,
    householdName: intake.householdName ?? null,
    incomeKobo: intake.incomeKobo,
    incomeNaira: Math.round(intake.incomeKobo / 100),
    goal: intake.goal,
    fixedCosts: intake.fixedCosts,
    notes: intake.notes ?? null,
    recentExpenses: intake.recentExpenseSummary ?? null,
  };

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: LLM_SYSTEM_PROMPT },
          { role: "user", content: JSON.stringify(userPayload) },
        ],
      }),
    });

    if (!res.ok) {
      console.error("Budget coach LLM error:", res.status, await res.text());
      return null;
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) return null;

    const parsed = parseLlmProposal(raw, intake.incomeKobo);
    if (!parsed) return null;

    return {
      ...parsed,
      tier: "CUSTOM",
      usedLlm: true,
    };
  } catch (err) {
    console.error("Budget coach LLM failed:", err);
    return null;
  }
}

/** Propose a personalized budget; falls back to deterministic 50/30/20 if LLM unavailable. */
export async function proposeBudget(intake: BudgetCoachIntake): Promise<BudgetCoachProposal> {
  if (intake.incomeKobo < 100_000) {
    return fallbackProposal(intake);
  }
  const llm = await llmPropose(intake);
  return llm ?? fallbackProposal(intake);
}
