import { ConversationState, type BudgetTier, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import {
  BUDGET_CATEGORIES,
  BUDGET_ENVELOPES,
  BUDGET_INCOME_PREFIX,
  INCOME_PRESET_LABELS,
  INCOME_PRESETS_KOBO,
  emptyBudgetTargets,
  goalTypeFromCoachLabel,
  splitIncome502020,
  type BudgetEnvelope,
  type BudgetPlanMeta,
  type BudgetTargets,
} from "../constants/budget.js";
import { resetSession, updateSession, getSession, getContext } from "../db/session.js";
import {
  buildBudgetTargetsFromLastMonth,
  formatBudgetTierBlock,
  getBudgetStatus,
  upsertMonthlyBudget,
  upsertHouseholdMonthlyBudget,
} from "../services/budget.js";
import { sendBudgetSummaryToUser } from "../services/budget-display.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { prisma } from "../db/client.js";
import { getUserHouseholdMembership } from "../services/household.js";
import { formatNaira, parseAmountToKobo } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import {
  AMOUNT_BUTTON_PREFIX,
  BUDGET_AMOUNT_PREFIX,
  MENU_ACTIONS,
} from "./states.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function categoryLabel(lang: Language, envelope: BudgetEnvelope): string {
  switch (envelope) {
    case "needs":
      return t(lang, "budgetEnvelopeNeeds");
    case "wants":
      return t(lang, "budgetEnvelopeWants");
    case "savings":
      return t(lang, "budgetEnvelopeSavings");
  }
}

async function sendBudgetMenu(phone: string, user: User) {
  const lang = langOf(user);
  const remindersLabel = user.budgetRemindersEnabled
    ? t(lang, "budgetRemindersOffAction")
    : t(lang, "budgetRemindersOnAction");
  const remindersId = user.budgetRemindersEnabled
    ? MENU_ACTIONS.BUDGET_REMINDERS_OFF
    : MENU_ACTIONS.BUDGET_REMINDERS_ON;

  await sendList(phone, t(lang, "budgetPlannerPrompt"), t(lang, "getStarted"), [
    {
      title: t(lang, "budgetSectionPersonal"),
      rows: [
        {
          id: MENU_ACTIONS.BUDGET_VIEW,
          title: t(lang, "budgetViewAction"),
          description: t(lang, "menuDescBudgetView"),
        },
        {
          id: MENU_ACTIONS.BUDGET_SET,
          title: t(lang, "budgetSetAction"),
          description: t(lang, "menuDescBudgetCoach"),
        },
        {
          id: remindersId,
          title: remindersLabel,
          description: t(lang, "budgetRemindersDesc"),
        },
      ],
    },
    {
      title: t(lang, "budgetSectionFamily"),
      rows: [
        {
          id: MENU_ACTIONS.BUDGET_FAMILY_MENU,
          title: t(lang, "householdSection"),
          description: t(lang, "householdMenuDesc"),
        },
        {
          id: MENU_ACTIONS.HOUSEHOLD_VIEW_LEDGER,
          title: t(lang, "householdLedgerAction"),
          description: t(lang, "householdLedgerActionDesc"),
        },
        {
          id: MENU_ACTIONS.BACK_TO_MENU,
          title: t(lang, "backToMenu"),
          description: t(lang, "menuDescMainMenu"),
        },
      ],
    },
  ]);
}

export { sendBudgetMenu };

export async function beginHouseholdBudgetSetup(
  phone: string,
  user: User,
  sessionId: string,
  householdId: string
) {
  const membership = await getUserHouseholdMembership(user.id);
  const name = membership?.household.name;
  const { beginBudgetCoach } = await import("./budget-coach-router.js");
  await beginBudgetCoach(phone, user, sessionId, {
    scope: "household",
    householdId,
    householdName: name,
  });
}

function planMetaFromContext(context: SessionContext): BudgetPlanMeta {
  const goalLabel = context.budgetCoachGoal ?? null;
  const goalType = goalTypeFromCoachLabel(goalLabel ?? undefined);
  const savingsKobo = context.budgetSavingsKobo ?? 0;
  return {
    tier: (context.budgetTier ?? "CUSTOM") as BudgetTier,
    monthlyIncomeKobo: context.budgetIncomeKobo ?? 0,
    needsKobo: context.budgetNeedsKobo ?? 0,
    wantsKobo: context.budgetWantsKobo ?? 0,
    savingsKobo,
    goalType,
    goalLabel,
    goalTargetKobo:
      goalType === "save" || goalType === "emergency" ? savingsKobo : null,
  };
}

async function sendTierMenu(phone: string, user: User, sessionId: string, scope: "personal" | "household" = "personal", householdId?: string) {
  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_SELECT_TIER,
    context: { budgetScope: scope, budgetHouseholdId: householdId },
  });
  await sendList(phone, t(lang, "budgetTierPrompt"), t(lang, "getStarted"), [
    {
      title: t(lang, "budgetTierSection"),
      rows: [
        {
          id: MENU_ACTIONS.BUDGET_TIER_FLEX,
          title: t(lang, "budgetTierFlex"),
          description: t(lang, "budgetTierFlexDesc"),
        },
        {
          id: MENU_ACTIONS.BUDGET_TIER_ZERO,
          title: t(lang, "budgetTierZero"),
          description: t(lang, "budgetTierZeroDesc"),
        },
        {
          id: MENU_ACTIONS.BUDGET_TIER_CUSTOM,
          title: t(lang, "budgetTierCustom"),
          description: t(lang, "budgetTierCustomDesc"),
        },
      ],
    },
  ]);
}

async function promptMonthlyIncome(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext
) {
  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_ENTER_INCOME,
    context,
  });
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

async function showFlexTierPreview(
  phone: string,
  user: User,
  sessionId: string,
  incomeKobo: number,
  context: SessionContext
) {
  const lang = langOf(user);
  const split = splitIncome502020(incomeKobo);

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_CONFIRM,
    context: {
      ...context,
      budgetTier: "FLEX_502020",
      budgetIncomeKobo: incomeKobo,
      budgetNeedsKobo: split.needsKobo,
      budgetWantsKobo: split.wantsKobo,
      budgetSavingsKobo: split.savingsKobo,
      budgetDraft: emptyBudgetTargets(),
    },
  });

  await sendButtons(
    phone,
    t(lang, "budgetFlexPreview", {
      income: formatNaira(incomeKobo),
      needs: formatNaira(split.needsKobo),
      wants: formatNaira(split.wantsKobo),
      savings: formatNaira(split.savingsKobo),
    }),
    [
      { id: MENU_ACTIONS.BUDGET_FLEX_ACCEPT, title: t(lang, "budgetSaveAction") },
      { id: MENU_ACTIONS.BUDGET_TIER_CUSTOM, title: t(lang, "budgetCustomizeEnvelopes") },
      { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
    ]
  );
}

async function promptEnvelope(
  phone: string,
  user: User,
  sessionId: string,
  index: number,
  scope: "personal" | "household",
  householdId: string | undefined,
  context: Partial<SessionContext>
) {
  const lang = langOf(user);
  const envelope = BUDGET_ENVELOPES[index];

  if (!envelope) {
    await showBudgetConfirm(
      phone,
      user,
      sessionId,
      emptyBudgetTargets(),
      scope,
      householdId,
      context
    );
    return;
  }

  // Zero-based: auto-fill savings as remaining after needs + wants
  if (
    context.budgetTier === "ZERO_BASED" &&
    envelope === "savings" &&
    (context.budgetIncomeKobo ?? 0) > 0
  ) {
    const income = context.budgetIncomeKobo ?? 0;
    const needs = context.budgetNeedsKobo ?? 0;
    const wants = context.budgetWantsKobo ?? 0;
    const savings = Math.max(0, income - needs - wants);
    await showBudgetConfirm(phone, user, sessionId, emptyBudgetTargets(), scope, householdId, {
      ...context,
      budgetSavingsKobo: savings,
    });
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_ENTER_AMOUNT,
    context: {
      ...context,
      budgetEnvelopeIndex: index,
      budgetScope: scope,
      budgetHouseholdId: householdId,
      budgetDraft: context.budgetDraft ?? emptyBudgetTargets(),
    },
  });

  const income = context.budgetIncomeKobo ?? 0;
  const assigned =
    (context.budgetNeedsKobo ?? 0) +
    (context.budgetWantsKobo ?? 0) +
    (context.budgetSavingsKobo ?? 0);
  const remainingHint =
    income > 0
      ? `\n\n${t(lang, "budgetZeroRemaining", { remaining: formatNaira(Math.max(0, income - assigned)) })}`
      : "";

  await sendList(
    phone,
    t(lang, "budgetEnterEnvelope", { envelope: categoryLabel(lang, envelope) }) + remainingHint,
    t(lang, "chooseAmount"),
    [
      {
        title: t(lang, "chooseAmount"),
        rows: [
          {
            id: `${BUDGET_AMOUNT_PREFIX}${Math.round(income * 0.5) || 5_000_000}`,
            title: formatNaira(Math.round(income * 0.5) || 5_000_000),
            description: categoryLabel(lang, envelope),
          },
          {
            id: `${BUDGET_AMOUNT_PREFIX}${Math.round(income * 0.3) || 3_000_000}`,
            title: formatNaira(Math.round(income * 0.3) || 3_000_000),
            description: categoryLabel(lang, envelope),
          },
          {
            id: `${BUDGET_AMOUNT_PREFIX}${Math.round(income * 0.2) || 2_000_000}`,
            title: formatNaira(Math.round(income * 0.2) || 2_000_000),
            description: categoryLabel(lang, envelope),
          },
          { id: MENU_ACTIONS.BUDGET_SKIP, title: t(lang, "budgetSkipCategory"), description: "₦0" },
          {
            id: `${AMOUNT_BUTTON_PREFIX}custom`,
            title: t(lang, "customAmount"),
            description: t(lang, "budgetCustomHint"),
          },
        ],
      },
    ]
  );
}

export async function handleBudgetSelectTier(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
) {
  const input = getInput(msg).trim();
  const sessionCtx = getContext(await getSession(user.id));
  const scope = sessionCtx.budgetScope === "household" ? "household" : "personal";
  const householdId = sessionCtx.budgetHouseholdId;

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_TIER_CUSTOM) {
    await promptMonthlyIncome(phone, user, sessionId, {
      budgetTier: "CUSTOM",
      budgetScope: scope,
      budgetHouseholdId: householdId,
    });
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_TIER_FLEX) {
    await promptMonthlyIncome(phone, user, sessionId, {
      budgetTier: "FLEX_502020",
      budgetScope: scope,
      budgetHouseholdId: householdId,
    });
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_TIER_ZERO) {
    await promptMonthlyIncome(phone, user, sessionId, {
      budgetTier: "ZERO_BASED",
      budgetScope: scope,
      budgetHouseholdId: householdId,
    });
    return;
  }

  await sendTierMenu(phone, user, sessionId, scope, householdId);
}

export async function handleBudgetEnterIncome(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (input === `${AMOUNT_BUTTON_PREFIX}custom`) {
    await sendText(phone, t(lang, "budgetIncomeCustomHint"));
    return;
  }

  let incomeKobo: number | null = null;
  if (input.startsWith(BUDGET_INCOME_PREFIX)) {
    incomeKobo = parseInt(input.slice(BUDGET_INCOME_PREFIX.length), 10);
  } else {
    incomeKobo = parseAmountToKobo(input);
  }

  if (incomeKobo === null || incomeKobo < 100_000) {
    await sendText(phone, t(lang, "budgetInvalidIncome"));
    await promptMonthlyIncome(phone, user, sessionId, context);
    return;
  }

  if (context.budgetTier === "FLEX_502020") {
    await showFlexTierPreview(phone, user, sessionId, incomeKobo, context);
    return;
  }

  // CUSTOM + ZERO_BASED: walk life envelopes (needs → wants → savings)
  await promptEnvelope(
    phone,
    user,
    sessionId,
    0,
    context.budgetScope ?? "personal",
    context.budgetHouseholdId,
    {
      ...context,
      budgetIncomeKobo: incomeKobo,
      budgetNeedsKobo: 0,
      budgetWantsKobo: 0,
      budgetSavingsKobo: 0,
      budgetDraft: emptyBudgetTargets(),
    }
  );
}

async function showBudgetConfirm(
  phone: string,
  user: User,
  sessionId: string,
  draft: BudgetTargets,
  scope: "personal" | "household" = "personal",
  householdId?: string,
  extraContext: Partial<SessionContext> = {}
) {
  const lang = langOf(user);
  const status = await getBudgetStatus(user.id);
  status.targets = draft;
  status.totalTargetKobo =
    (extraContext.budgetNeedsKobo ?? 0) +
    (extraContext.budgetWantsKobo ?? 0) +
    (extraContext.budgetSavingsKobo ?? 0);
  status.tier = (extraContext.budgetTier ?? status.tier) as BudgetTier;
  status.monthlyIncomeKobo = extraContext.budgetIncomeKobo ?? status.monthlyIncomeKobo;
  status.needsKobo = extraContext.budgetNeedsKobo ?? status.needsKobo;
  status.wantsKobo = extraContext.budgetWantsKobo ?? status.wantsKobo;
  status.savingsKobo = extraContext.budgetSavingsKobo ?? status.savingsKobo;
  status.hasBudget = status.totalTargetKobo > 0 || status.monthlyIncomeKobo > 0;

  if (status.tier === "ZERO_BASED" && status.monthlyIncomeKobo > 0) {
    const assigned = status.needsKobo + status.wantsKobo + status.savingsKobo;
    if (Math.abs(assigned - status.monthlyIncomeKobo) > 100) {
      await sendText(
        phone,
        t(lang, "budgetZeroUnbalanced", {
          income: formatNaira(status.monthlyIncomeKobo),
          assigned: formatNaira(assigned),
          diff: formatNaira(Math.abs(status.monthlyIncomeKobo - assigned)),
        })
      );
      await promptEnvelope(phone, user, sessionId, 0, scope, householdId, {
        ...extraContext,
        budgetNeedsKobo: 0,
        budgetWantsKobo: 0,
        budgetSavingsKobo: 0,
      });
      return;
    }
  }

  if (!status.hasBudget) {
    await sendText(phone, t(lang, "budgetNothingSet"));
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_CONFIRM,
    context: {
      budgetDraft: draft,
      budgetScope: scope,
      budgetHouseholdId: householdId,
      ...extraContext,
    },
  });

  const heading =
    scope === "household"
      ? `${t(lang, "householdBudgetConfirmHeading")}\n\n${formatBudgetTierBlock(lang, status)}`
      : formatBudgetTierBlock(lang, status);

  await sendButtons(phone, `${heading}\n\n${t(lang, "budgetConfirmHint")}`, [
    { id: MENU_ACTIONS.BUDGET_CONFIRM_YES, title: t(lang, "budgetSaveAction") },
    { id: MENU_ACTIONS.BUDGET_SET, title: t(lang, "budgetStartOverAction") },
    { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
  ]);
}

function parseBudgetAmount(input: string): number | "skip" | "custom" | null {
  if (input === MENU_ACTIONS.BUDGET_SKIP || input === MENU_ACTIONS.BUDGET_ZERO_WANTS_SKIP) return "skip";
  if (input === `${AMOUNT_BUTTON_PREFIX}custom`) return "custom";
  if (input.startsWith(BUDGET_AMOUNT_PREFIX)) {
    const kobo = parseInt(input.slice(BUDGET_AMOUNT_PREFIX.length), 10);
    return Number.isFinite(kobo) && kobo >= 0 ? kobo : null;
  }
  const kobo = parseAmountToKobo(input);
  return kobo !== null && kobo >= 0 ? kobo : null;
}

export async function startBudgetFlow(phone: string, user: User, sessionId: string) {
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_MENU,
    context: {},
  });
  await sendBudgetMenu(phone, user);
}

export async function handleBudgetActionFromIdle(
  phone: string,
  user: User,
  sessionId: string,
  action: string
) {
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_MENU,
    context: {},
  });
  await handleBudgetMenu(phone, user, sessionId, {
    id: "budget-action",
    from: phone,
    type: "interactive",
    buttonId: action,
  });
}

export async function handleBudgetMenu(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_VIEW) {
    await sendBudgetSummaryToUser(phone, user);
    await resetSession(sessionId);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_SET) {
    const { beginBudgetCoach } = await import("./budget-coach-router.js");
    await beginBudgetCoach(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_USE_LAST) {
    const last = await getBudgetStatus(user.id);
    if (!last.hasBudget && last.monthlyIncomeKobo <= 0) {
      const draft = await buildBudgetTargetsFromLastMonth(user.id);
      const total = BUDGET_CATEGORIES.reduce((sum, key) => sum + draft[key], 0);
      if (total <= 0) {
        await sendText(phone, t(lang, "budgetNoLastMonth"));
        await sendBudgetMenu(phone, user);
        return;
      }
    }
    // Prefer last month's income envelopes when available
    if (last.monthlyIncomeKobo > 0) {
      await showBudgetConfirm(phone, user, sessionId, emptyBudgetTargets(), "personal", undefined, {
        budgetTier: last.tier,
        budgetIncomeKobo: last.monthlyIncomeKobo,
        budgetNeedsKobo: last.needsKobo,
        budgetWantsKobo: last.wantsKobo,
        budgetSavingsKobo: last.savingsKobo,
        budgetDraft: emptyBudgetTargets(),
      });
      return;
    }
    await sendTierMenu(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.HOUSEHOLD_VIEW_LEDGER) {
    const { sendHouseholdLedger } = await import("./household-expense-router.js");
    await sendHouseholdLedger(phone, user);
    await sendBudgetMenu(phone, user);
    return;
  }

  if (
    input === MENU_ACTIONS.HOUSEHOLD_BILL_ADD ||
    input === MENU_ACTIONS.HOUSEHOLD_BILL_LIST
  ) {
    const bills = await import("./household-bills-router.js");
    if (await bills.tryHandleBillMenuAction(phone, user, sessionId, input)) return;
  }

  if (input.startsWith(MENU_ACTIONS.HOUSEHOLD_TRANSFER_PREFIX)) {
    const household = await import("./household-budget-router.js");
    await household.handleAdminTransferPick(phone, user, sessionId, input);
    return;
  }

  if (input.startsWith(MENU_ACTIONS.HOUSEHOLD_BILL_ASSIGN_PREFIX)) {
    const bills = await import("./household-bills-router.js");
    await bills.handleBillAssignPick(phone, user, sessionId, input);
    return;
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
    input === MENU_ACTIONS.BUDGET_FAMILY_TRANSFER
  ) {
    const household = await import("./household-budget-router.js");
    await household.handleHouseholdBudgetAction(phone, user, sessionId, input);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_REMINDERS_ON || input === MENU_ACTIONS.BUDGET_REMINDERS_OFF) {
    const enabled = input === MENU_ACTIONS.BUDGET_REMINDERS_ON;
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { budgetRemindersEnabled: enabled },
    });
    await sendText(
      phone,
      enabled ? t(lang, "budgetRemindersEnabled") : t(lang, "budgetRemindersDisabled")
    );
    await sendBudgetMenu(phone, updated);
    return;
  }

  await sendBudgetMenu(phone, user);
}

export async function handleBudgetEnterAmount(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (input === `${AMOUNT_BUTTON_PREFIX}custom`) {
    await sendText(phone, t(lang, "budgetCustomHint"));
    return;
  }

  const parsed = parseBudgetAmount(input);
  if (parsed === "custom") {
    await sendText(phone, t(lang, "budgetCustomHint"));
    return;
  }
  if (parsed === null) {
    await sendText(phone, t(lang, "budgetInvalidAmount"));
    const index = context.budgetEnvelopeIndex ?? 0;
    await promptEnvelope(
      phone,
      user,
      sessionId,
      index,
      context.budgetScope ?? "personal",
      context.budgetHouseholdId,
      context
    );
    return;
  }

  const amount = parsed === "skip" ? 0 : parsed;
  const index = context.budgetEnvelopeIndex ?? 0;
  const envelope = BUDGET_ENVELOPES[index] ?? "needs";
  const nextContext: SessionContext = { ...context };
  if (envelope === "needs") nextContext.budgetNeedsKobo = amount;
  else if (envelope === "wants") nextContext.budgetWantsKobo = amount;
  else nextContext.budgetSavingsKobo = amount;

  await promptEnvelope(
    phone,
    user,
    sessionId,
    index + 1,
    context.budgetScope ?? "personal",
    context.budgetHouseholdId,
    nextContext
  );
}

export async function handleBudgetConfirm(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  const { handleBudgetCoachAdjust } = await import("./budget-coach-router.js");
  if (await handleBudgetCoachAdjust(phone, user, sessionId, input, context)) {
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_SET) {
    const { beginBudgetCoach } = await import("./budget-coach-router.js");
    await beginBudgetCoach(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_TIER_CUSTOM && context.budgetIncomeKobo) {
    await promptEnvelope(phone, user, sessionId, 0, context.budgetScope ?? "personal", context.budgetHouseholdId, {
      ...context,
      budgetTier: "CUSTOM",
      budgetNeedsKobo: 0,
      budgetWantsKobo: 0,
      budgetSavingsKobo: 0,
    });
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FLEX_ACCEPT || input === MENU_ACTIONS.BUDGET_CONFIRM_YES) {
    const draft = emptyBudgetTargets();
    const meta = planMetaFromContext(context);
    const total = meta.needsKobo + meta.wantsKobo + meta.savingsKobo;
    if (context.budgetScope === "household" && context.budgetHouseholdId) {
      await upsertHouseholdMonthlyBudget(context.budgetHouseholdId, draft, new Date(), meta);
      await resetSession(sessionId);
      await sendText(phone, t(lang, "householdBudgetSaved", { total: formatNaira(total) }));
      if (meta.savingsKobo > 0) {
        await sendText(phone, t(lang, "budgetSavingsGoalSet", { savings: formatNaira(meta.savingsKobo) }));
      }
      const household = await import("./household-budget-router.js");
      await household.handleHouseholdBudgetAction(
        phone,
        user,
        sessionId,
        MENU_ACTIONS.BUDGET_FAMILY_VIEW
      );
      return;
    }
    await upsertMonthlyBudget(user.id, draft, new Date(), meta);
    await resetSession(sessionId);
    await sendText(phone, t(lang, "budgetSaved", { total: formatNaira(total) }));
    if (meta.savingsKobo > 0) {
      await sendText(phone, t(lang, "budgetSavingsGoalSet", { savings: formatNaira(meta.savingsKobo) }));
    }
    await sendBudgetSummaryToUser(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FLEX_ADJUST) {
    await promptEnvelope(phone, user, sessionId, 0, context.budgetScope ?? "personal", context.budgetHouseholdId, {
      ...context,
      budgetTier: "CUSTOM",
      budgetNeedsKobo: 0,
      budgetWantsKobo: 0,
      budgetSavingsKobo: 0,
    });
    return;
  }

  await showBudgetConfirm(
    phone,
    user,
    sessionId,
    emptyBudgetTargets(),
    context.budgetScope ?? "personal",
    context.budgetHouseholdId,
    context
  );
}
