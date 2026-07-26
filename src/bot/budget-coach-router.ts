import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import {
  BUDGET_INCOME_PREFIX,
  INCOME_PRESET_LABELS,
  INCOME_PRESETS_KOBO,
  emptyBudgetTargets,
  type BudgetEnvelope,
} from "../constants/budget.js";
import { resetSession, updateSession } from "../db/session.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import {
  normalizeProposal,
  proposeBudget,
  type BudgetCoachIntake,
  type BudgetCoachScope,
} from "../services/budget-coach.js";
import { summarizeRecentHouseholdExpenses } from "../services/budget.js";
import { getUserHouseholdMembership } from "../services/household.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira, parseAmountToKobo } from "../utils/helpers.js";
import { AMOUNT_BUTTON_PREFIX, MENU_ACTIONS } from "./states.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function envelopeLabel(lang: Language, envelope: BudgetEnvelope): string {
  switch (envelope) {
    case "needs":
      return t(lang, "budgetEnvelopeNeeds");
    case "wants":
      return t(lang, "budgetEnvelopeWants");
    case "savings":
      return t(lang, "budgetEnvelopeSavings");
  }
}

function lagosMonthLabel(reference = new Date()): string {
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    month: "long",
    year: "numeric",
  }).format(reference);
}

export async function resolveBudgetCoachScope(user: User): Promise<{
  scope: BudgetCoachScope;
  householdId?: string;
  householdName?: string;
}> {
  const membership = await getUserHouseholdMembership(user.id);
  if (membership) {
    return {
      scope: "household",
      householdId: membership.householdId,
      householdName: membership.household.name,
    };
  }
  return { scope: "personal" };
}

async function promptCoachIncome(phone: string, user: User, sessionId: string, context: SessionContext) {
  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_COACH,
    context: { ...context, budgetCoachStep: "income" },
  });

  const scopeIntro =
    context.budgetScope === "household" && context.budgetCoachHouseholdName
      ? t(lang, "budgetCoachScopeHousehold", {
          month: lagosMonthLabel(),
          name: context.budgetCoachHouseholdName,
        })
      : t(lang, "budgetCoachScopePersonal", { month: lagosMonthLabel() });

  await sendText(phone, `${scopeIntro}\n\n${t(lang, "budgetCoachIntro")}`);
  await sendList(phone, t(lang, "budgetEnterIncome"), t(lang, "chooseAmount"), [
    {
      title: t(lang, "budgetIncomePresets"),
      rows: [
        ...INCOME_PRESETS_KOBO.map((kobo, i) => ({
          id: `${BUDGET_INCOME_PREFIX}${kobo}`,
          title: INCOME_PRESET_LABELS[i]!,
          description: t(lang, "budgetIncomePresetDesc"),
        })),
        {
          id: `${AMOUNT_BUTTON_PREFIX}custom`,
          title: t(lang, "customAmount"),
          description: t(lang, "budgetCustomHint"),
        },
      ],
    },
  ]);
}

async function promptCoachGoal(phone: string, user: User, sessionId: string, context: SessionContext) {
  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_COACH,
    context: { ...context, budgetCoachStep: "goal" },
  });
  await sendList(phone, t(lang, "budgetCoachGoalPrompt"), t(lang, "getStarted"), [
    {
      title: t(lang, "budgetCoachGoalSection"),
      rows: [
        {
          id: MENU_ACTIONS.BUDGET_GOAL_SAVE,
          title: t(lang, "budgetCoachGoalSave"),
          description: t(lang, "budgetCoachGoalSaveDesc"),
        },
        {
          id: MENU_ACTIONS.BUDGET_GOAL_CUT,
          title: t(lang, "budgetCoachGoalCut"),
          description: t(lang, "budgetCoachGoalCutDesc"),
        },
        {
          id: MENU_ACTIONS.BUDGET_GOAL_EMERGENCY,
          title: t(lang, "budgetCoachGoalEmergency"),
          description: t(lang, "budgetCoachGoalEmergencyDesc"),
        },
        {
          id: MENU_ACTIONS.BUDGET_GOAL_TRACK,
          title: t(lang, "budgetCoachGoalTrack"),
          description: t(lang, "budgetCoachGoalTrackDesc"),
        },
      ],
    },
  ]);
}

async function promptCoachFixed(phone: string, user: User, sessionId: string, context: SessionContext) {
  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_COACH,
    context: { ...context, budgetCoachStep: "fixed" },
  });
  await sendText(phone, t(lang, "budgetCoachFixedPrompt"));
}

async function promptCoachNotes(phone: string, user: User, sessionId: string, context: SessionContext) {
  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_COACH,
    context: { ...context, budgetCoachStep: "notes" },
  });
  await sendButtons(phone, t(lang, "budgetCoachNotesPrompt"), [
    { id: MENU_ACTIONS.BUDGET_COACH_SKIP_NOTES, title: t(lang, "budgetCoachSkipNotes") },
    { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
  ]);
}

async function showCoachProposal(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext
) {
  const lang = langOf(user);
  await sendText(phone, t(lang, "budgetCoachThinking"));

  let recentExpenseSummary: string | undefined;
  if (context.budgetScope === "household" && context.budgetHouseholdId) {
    recentExpenseSummary = await summarizeRecentHouseholdExpenses(context.budgetHouseholdId);
  }

  const intake: BudgetCoachIntake = {
    incomeKobo: context.budgetIncomeKobo ?? 0,
    goal: context.budgetCoachGoal ?? "",
    fixedCosts: context.budgetCoachFixedCosts ?? "",
    notes: context.budgetCoachNotes,
    scope: context.budgetScope === "household" ? "household" : "personal",
    householdName: context.budgetCoachHouseholdName,
    recentExpenseSummary,
    monthLabel: lagosMonthLabel(),
  };

  const proposal = await proposeBudget(intake);

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_CONFIRM,
    context: {
      ...context,
      budgetTier: proposal.tier,
      budgetNeedsKobo: proposal.needsKobo,
      budgetWantsKobo: proposal.wantsKobo,
      budgetSavingsKobo: proposal.savingsKobo,
      budgetCoachRationale: proposal.rationale,
      budgetDraft: emptyBudgetTargets(),
      budgetCoachStep: undefined,
      budgetCoachTweakEnvelope: undefined,
    },
  });

  const body = t(lang, "budgetCoachProposal", {
    income: formatNaira(intake.incomeKobo),
    needs: formatNaira(proposal.needsKobo),
    wants: formatNaira(proposal.wantsKobo),
    savings: formatNaira(proposal.savingsKobo),
    rationale: proposal.rationale,
  });

  await sendButtons(phone, body, [
    { id: MENU_ACTIONS.BUDGET_CONFIRM_YES, title: t(lang, "budgetCoachLooksGood") },
    { id: MENU_ACTIONS.BUDGET_ADJUST_NEEDS, title: t(lang, "budgetCoachAdjustNeeds") },
    { id: MENU_ACTIONS.BUDGET_ADJUST_WANTS, title: t(lang, "budgetCoachAdjustWants") },
  ]);
  await sendButtons(phone, t(lang, "budgetCoachTweakFooter"), [
    { id: MENU_ACTIONS.BUDGET_ADJUST_SAVINGS, title: t(lang, "budgetCoachAdjustSavings") },
    { id: MENU_ACTIONS.BUDGET_SET, title: t(lang, "budgetStartOverAction") },
    { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
  ]);
}

async function promptTweakEnvelope(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  envelope: BudgetEnvelope
) {
  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_COACH,
    context: {
      ...context,
      budgetCoachStep: "tweak",
      budgetCoachTweakEnvelope: envelope,
    },
  });
  await sendText(
    phone,
    t(lang, "budgetCoachTweakPrompt", { envelope: envelopeLabel(lang, envelope) })
  );
}

function parseIncomeInput(input: string): number | "custom" | null {
  if (input === `${AMOUNT_BUTTON_PREFIX}custom`) return "custom";
  if (input.startsWith(BUDGET_INCOME_PREFIX)) {
    const kobo = parseInt(input.slice(BUDGET_INCOME_PREFIX.length), 10);
    return Number.isFinite(kobo) ? kobo : null;
  }
  return parseAmountToKobo(input);
}

function goalFromButton(input: string): string | null {
  switch (input) {
    case MENU_ACTIONS.BUDGET_GOAL_SAVE:
      return "Save more";
    case MENU_ACTIONS.BUDGET_GOAL_CUT:
      return "Cut overspending";
    case MENU_ACTIONS.BUDGET_GOAL_EMERGENCY:
      return "Build emergency fund";
    case MENU_ACTIONS.BUDGET_GOAL_TRACK:
      return "Track spending together";
    default:
      return null;
  }
}

/** Start AI budget coach (personal or household scope). */
export async function beginBudgetCoach(
  phone: string,
  user: User,
  sessionId: string,
  forced?: { scope: BudgetCoachScope; householdId?: string; householdName?: string }
) {
  const resolved = forced ?? (await resolveBudgetCoachScope(user));
  const context: SessionContext = {
    budgetScope: resolved.scope,
    budgetHouseholdId: resolved.householdId,
    budgetCoachHouseholdName: resolved.householdName,
    budgetDraft: emptyBudgetTargets(),
  };
  await promptCoachIncome(phone, user, sessionId, context);
}

export async function handleBudgetCoach(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();
  const step = context.budgetCoachStep ?? "income";

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (step === "tweak") {
    const envelope = context.budgetCoachTweakEnvelope ?? "needs";
    const parsed = parseAmountToKobo(input);
    if (parsed === null || parsed < 0) {
      await sendText(phone, t(lang, "budgetInvalidAmount"));
      await promptTweakEnvelope(phone, user, sessionId, context, envelope);
      return;
    }
    const income = context.budgetIncomeKobo ?? 0;
    let needs = context.budgetNeedsKobo ?? 0;
    let wants = context.budgetWantsKobo ?? 0;
    let savings = context.budgetSavingsKobo ?? 0;
    if (envelope === "needs") needs = parsed;
    else if (envelope === "wants") wants = parsed;
    else savings = parsed;
    const normalized = normalizeProposal(income, needs, wants, savings);
    const nextContext: SessionContext = {
      ...context,
      budgetTier: "CUSTOM",
      budgetNeedsKobo: normalized.needsKobo,
      budgetWantsKobo: normalized.wantsKobo,
      budgetSavingsKobo: normalized.savingsKobo,
    };
    await showCoachProposal(phone, user, sessionId, nextContext);
    return;
  }

  if (step === "income") {
    if (input === `${AMOUNT_BUTTON_PREFIX}custom`) {
      await sendText(phone, t(lang, "budgetIncomeCustomHint"));
      return;
    }
    const parsed = parseIncomeInput(input);
    if (parsed === "custom") {
      await sendText(phone, t(lang, "budgetIncomeCustomHint"));
      return;
    }
    if (parsed === null || parsed < 100_000) {
      await sendText(phone, t(lang, "budgetInvalidIncome"));
      await promptCoachIncome(phone, user, sessionId, context);
      return;
    }
    await promptCoachGoal(phone, user, sessionId, {
      ...context,
      budgetIncomeKobo: parsed,
    });
    return;
  }

  if (step === "goal") {
    const fromBtn = goalFromButton(input);
    const goal = fromBtn ?? input.slice(0, 200);
    if (!goal.trim()) {
      await promptCoachGoal(phone, user, sessionId, context);
      return;
    }
    await promptCoachFixed(phone, user, sessionId, {
      ...context,
      budgetCoachGoal: goal.trim(),
    });
    return;
  }

  if (step === "fixed") {
    await promptCoachNotes(phone, user, sessionId, {
      ...context,
      budgetCoachFixedCosts: input.slice(0, 300),
    });
    return;
  }

  if (step === "notes") {
    const notes =
      input === MENU_ACTIONS.BUDGET_COACH_SKIP_NOTES ? undefined : input.slice(0, 300);
    await showCoachProposal(phone, user, sessionId, {
      ...context,
      budgetCoachNotes: notes,
    });
  }
}

/** Handle adjust buttons while in BUDGET_CONFIRM (coach proposal). */
export async function handleBudgetCoachAdjust(
  phone: string,
  user: User,
  sessionId: string,
  input: string,
  context: SessionContext
): Promise<boolean> {
  if (input === MENU_ACTIONS.BUDGET_ADJUST_NEEDS) {
    await promptTweakEnvelope(phone, user, sessionId, context, "needs");
    return true;
  }
  if (input === MENU_ACTIONS.BUDGET_ADJUST_WANTS) {
    await promptTweakEnvelope(phone, user, sessionId, context, "wants");
    return true;
  }
  if (input === MENU_ACTIONS.BUDGET_ADJUST_SAVINGS) {
    await promptTweakEnvelope(phone, user, sessionId, context, "savings");
    return true;
  }
  return false;
}
