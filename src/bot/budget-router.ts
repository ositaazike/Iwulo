import { ConversationState, type BudgetTier, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import {
  BUDGET_CATEGORIES,
  BUDGET_INCOME_PREFIX,
  INCOME_PRESET_LABELS,
  INCOME_PRESETS_KOBO,
  emptyBudgetTargets,
  splitIncome502020,
  suggestBillTargetsFromNeeds,
  sumBudgetTargets,
  type BudgetCategory,
  type BudgetPlanMeta,
  type BudgetTargets,
} from "../constants/budget.js";
import { resetSession, updateSession } from "../db/session.js";
import {
  buildBudgetTargetsFromLastMonth,
  formatBudgetConfirmText,
  formatBudgetTierBlock,
  getBudgetStatus,
  upsertMonthlyBudget,
  upsertHouseholdMonthlyBudget,
} from "../services/budget.js";
import { sendBudgetSummaryToUser } from "../services/budget-display.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { prisma } from "../db/client.js";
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

function categoryLabel(lang: Language, category: BudgetCategory): string {
  switch (category) {
    case "electricity":
      return t(lang, "budgetCategoryElectricity");
    case "airtime":
      return t(lang, "budgetCategoryAirtime");
    case "data":
      return t(lang, "budgetCategoryData");
    case "education":
      return t(lang, "budgetCategoryEducation");
  }
}

function draftFromContext(context: SessionContext): BudgetTargets {
  const draft = context.budgetDraft ?? emptyBudgetTargets();
  return {
    electricity: draft.electricity ?? 0,
    airtime: draft.airtime ?? 0,
    data: draft.data ?? 0,
    education: draft.education ?? 0,
  };
}

async function sendBudgetMenu(phone: string, user: User) {
  const lang = langOf(user);
  const remindersLabel = user.budgetRemindersEnabled
    ? t(lang, "budgetRemindersOffAction")
    : t(lang, "budgetRemindersOnAction");
  const remindersId = user.budgetRemindersEnabled
    ? MENU_ACTIONS.BUDGET_REMINDERS_OFF
    : MENU_ACTIONS.BUDGET_REMINDERS_ON;

  await sendList(phone, t(lang, "budgetMenuPrompt"), t(lang, "getStarted"), [
    {
      title: t(lang, "budgetSectionPersonal"),
      rows: [
        {
          id: MENU_ACTIONS.BUDGET_VIEW,
          title: t(lang, "budgetViewAction"),
          description: t(lang, "menuDescSpending"),
        },
        {
          id: MENU_ACTIONS.BUDGET_SET,
          title: t(lang, "budgetSetAction"),
          description: t(lang, "menuDescBudget"),
        },
        {
          id: MENU_ACTIONS.BUDGET_USE_LAST,
          title: t(lang, "budgetUseLastAction"),
          description: t(lang, "budgetUseLastDesc"),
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
          id: remindersId,
          title: remindersLabel,
          description: t(lang, "budgetRemindersDesc"),
        },
      ],
    },
  ]);
}

export { sendBudgetMenu };

async function beginBudgetSetupInternal(
  phone: string,
  user: User,
  sessionId: string,
  draft: BudgetTargets,
  scope: "personal" | "household",
  householdId?: string,
  extraContext: Partial<SessionContext> = {}
) {
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_ENTER_AMOUNT,
    context: {
      budgetDraft: draft,
      budgetCategoryIndex: 0,
      budgetScope: scope,
      budgetHouseholdId: householdId,
      ...extraContext,
    },
  });
  await promptBudgetCategory(phone, user, sessionId, draft, 0, scope, householdId, extraContext);
}

export async function beginHouseholdBudgetSetup(
  phone: string,
  user: User,
  sessionId: string,
  householdId: string
) {
  await beginBudgetSetupInternal(phone, user, sessionId, emptyBudgetTargets(), "household", householdId);
}

function planMetaFromContext(context: SessionContext): BudgetPlanMeta {
  return {
    tier: (context.budgetTier ?? "CUSTOM") as BudgetTier,
    monthlyIncomeKobo: context.budgetIncomeKobo ?? 0,
    needsKobo: context.budgetNeedsKobo ?? 0,
    wantsKobo: context.budgetWantsKobo ?? 0,
    savingsKobo: context.budgetSavingsKobo ?? 0,
  };
}

async function sendTierMenu(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_SELECT_TIER,
    context: { budgetScope: "personal" },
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
  const draft = suggestBillTargetsFromNeeds(split.needsKobo);

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_CONFIRM,
    context: {
      ...context,
      budgetTier: "FLEX_502020",
      budgetIncomeKobo: incomeKobo,
      budgetNeedsKobo: split.needsKobo,
      budgetWantsKobo: split.wantsKobo,
      budgetSavingsKobo: split.savingsKobo,
      budgetDraft: draft,
    },
  });

  await sendButtons(
    phone,
    t(lang, "budgetFlexPreview", {
      income: formatNaira(incomeKobo),
      needs: formatNaira(split.needsKobo),
      wants: formatNaira(split.wantsKobo),
      savings: formatNaira(split.savingsKobo),
      bills: formatNaira(sumBudgetTargets(draft)),
    }),
    [
      { id: MENU_ACTIONS.BUDGET_FLEX_ACCEPT, title: t(lang, "budgetSaveAction") },
      { id: MENU_ACTIONS.BUDGET_FLEX_ADJUST, title: t(lang, "budgetAdjustBillsAction") },
      { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
    ]
  );
}

function remainingZeroBasedKobo(context: SessionContext, draft: BudgetTargets): number {
  const income = context.budgetIncomeKobo ?? 0;
  const wants = context.budgetWantsKobo ?? 0;
  return income - sumBudgetTargets(draft) - wants;
}

async function promptZeroBasedWants(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  draft: BudgetTargets
) {
  const lang = langOf(user);
  const remaining = remainingZeroBasedKobo(context, draft);
  const suggested = Math.max(0, Math.round((context.budgetIncomeKobo ?? 0) * 0.3));

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_ENTER_AMOUNT,
    context: { ...context, budgetDraft: draft, budgetAssignWants: true },
  });

  await sendList(
    phone,
    t(lang, "budgetZeroWantsPrompt", { remaining: formatNaira(remaining) }),
    t(lang, "chooseAmount"),
    [
      {
        title: t(lang, "chooseAmount"),
        rows: [
          {
            id: `${BUDGET_AMOUNT_PREFIX}${suggested}`,
            title: formatNaira(suggested),
            description: t(lang, "budgetTierZeroWantsDesc"),
          },
          { id: MENU_ACTIONS.BUDGET_ZERO_WANTS_SKIP, title: t(lang, "budgetSkipCategory"), description: "₦0" },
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

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_TIER_CUSTOM) {
    await beginBudgetSetup(phone, user, sessionId, emptyBudgetTargets(), {
      budgetTier: "CUSTOM",
    });
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_TIER_FLEX) {
    await promptMonthlyIncome(phone, user, sessionId, { budgetTier: "FLEX_502020", budgetScope: "personal" });
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_TIER_ZERO) {
    await promptMonthlyIncome(phone, user, sessionId, { budgetTier: "ZERO_BASED", budgetScope: "personal" });
    return;
  }

  await sendTierMenu(phone, user, sessionId);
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

  if (context.budgetTier === "ZERO_BASED") {
    await beginBudgetSetup(phone, user, sessionId, emptyBudgetTargets(), {
      ...context,
      budgetIncomeKobo: incomeKobo,
    });
    return;
  }

  await sendTierMenu(phone, user, sessionId);
}

async function beginBudgetSetup(
  phone: string,
  user: User,
  sessionId: string,
  draft: BudgetTargets,
  extraContext: Partial<SessionContext> = {}
) {
  await beginBudgetSetupInternal(phone, user, sessionId, draft, "personal", undefined, extraContext);
}

async function promptBudgetCategory(
  phone: string,
  user: User,
  sessionId: string,
  draft: BudgetTargets,
  index: number,
  scope: "personal" | "household" = "personal",
  householdId?: string,
  extraContext: Partial<SessionContext> = {}
) {
  const lang = langOf(user);
  const category = BUDGET_CATEGORIES[index];
  if (!category) {
    if (extraContext.budgetTier === "ZERO_BASED" && !extraContext.budgetAssignWants) {
      await promptZeroBasedWants(phone, user, sessionId, extraContext as SessionContext, draft);
      return;
    }
    await showBudgetConfirm(phone, user, sessionId, draft, scope, householdId, extraContext);
    return;
  }

  const incomeHint =
    extraContext.budgetTier === "ZERO_BASED" && extraContext.budgetIncomeKobo
      ? `\n\n${t(lang, "budgetZeroRemaining", {
          remaining: formatNaira(remainingZeroBasedKobo(extraContext as SessionContext, draft)),
        })}`
      : "";

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_ENTER_AMOUNT,
    context: {
      budgetDraft: draft,
      budgetCategoryIndex: index,
      budgetScope: scope,
      budgetHouseholdId: householdId,
      ...extraContext,
    },
  });

  await sendList(
    phone,
    t(lang, "budgetEnterCategory", { category: categoryLabel(lang, category) }) + incomeHint,
    t(lang, "chooseAmount"),
    [
      {
        title: t(lang, "chooseAmount"),
        rows: [
          {
            id: `${BUDGET_AMOUNT_PREFIX}500000`,
            title: "₦5,000",
            description: categoryLabel(lang, category),
          },
          {
            id: `${BUDGET_AMOUNT_PREFIX}1000000`,
            title: "₦10,000",
            description: categoryLabel(lang, category),
          },
          {
            id: `${BUDGET_AMOUNT_PREFIX}2000000`,
            title: "₦20,000",
            description: categoryLabel(lang, category),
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
  status.totalTargetKobo = BUDGET_CATEGORIES.reduce((sum, key) => sum + draft[key], 0);
  status.tier = (extraContext.budgetTier ?? status.tier) as BudgetTier;
  status.monthlyIncomeKobo = extraContext.budgetIncomeKobo ?? status.monthlyIncomeKobo;
  status.needsKobo = extraContext.budgetNeedsKobo ?? status.needsKobo;
  status.wantsKobo = extraContext.budgetWantsKobo ?? status.wantsKobo;
  status.savingsKobo = extraContext.budgetSavingsKobo ?? status.savingsKobo;
  status.hasBudget = status.totalTargetKobo > 0 || status.monthlyIncomeKobo > 0;

  if (status.tier === "ZERO_BASED" && status.monthlyIncomeKobo > 0) {
    const assigned =
      status.totalTargetKobo + status.wantsKobo + status.savingsKobo;
    if (assigned !== status.monthlyIncomeKobo) {
      await sendText(
        phone,
        t(lang, "budgetZeroUnbalanced", {
          income: formatNaira(status.monthlyIncomeKobo),
          assigned: formatNaira(assigned),
          diff: formatNaira(Math.abs(status.monthlyIncomeKobo - assigned)),
        })
      );
      await promptBudgetCategory(phone, user, sessionId, draft, 0, scope, householdId, extraContext);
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

  const tierBlock =
    status.tier !== "CUSTOM" && status.monthlyIncomeKobo > 0
      ? `${formatBudgetTierBlock(lang, status)}\n\n`
      : "";
  const heading =
    scope === "household"
      ? `${t(lang, "householdBudgetConfirmHeading")}\n\n${tierBlock}${formatBudgetConfirmText(lang, status)}`
      : tierBlock + formatBudgetConfirmText(lang, status);

  await sendButtons(phone, heading, [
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
    await sendTierMenu(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_USE_LAST) {
    const draft = await buildBudgetTargetsFromLastMonth(user.id);
    const total = BUDGET_CATEGORIES.reduce((sum, key) => sum + draft[key], 0);
    if (total <= 0) {
      await sendText(phone, t(lang, "budgetNoLastMonth"));
      await sendBudgetMenu(phone, user);
      return;
    }
    await beginBudgetSetup(phone, user, sessionId, draft);
    return;
  }

  if (
    input === MENU_ACTIONS.BUDGET_FAMILY_MENU ||
    input === MENU_ACTIONS.BUDGET_FAMILY_CREATE ||
    input === MENU_ACTIONS.BUDGET_FAMILY_JOIN ||
    input === MENU_ACTIONS.BUDGET_FAMILY_VIEW ||
    input === MENU_ACTIONS.BUDGET_FAMILY_INVITE ||
    input === MENU_ACTIONS.BUDGET_FAMILY_SET ||
    input === MENU_ACTIONS.BUDGET_FAMILY_LEAVE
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
    const draft = draftFromContext(context);
    if (context.budgetAssignWants) {
      await promptZeroBasedWants(phone, user, sessionId, context, draft);
      return;
    }
    const index = context.budgetCategoryIndex ?? 0;
    await promptBudgetCategory(
      phone,
      user,
      sessionId,
      draft,
      index,
      context.budgetScope ?? "personal",
      context.budgetHouseholdId,
      context
    );
    return;
  }

  const draft = draftFromContext(context);

  if (context.budgetAssignWants) {
    const wantsKobo = parsed === "skip" ? 0 : parsed;
    const income = context.budgetIncomeKobo ?? 0;
    const savingsKobo = income - sumBudgetTargets(draft) - wantsKobo;
    await showBudgetConfirm(phone, user, sessionId, draft, context.budgetScope ?? "personal", context.budgetHouseholdId, {
      ...context,
      budgetWantsKobo: wantsKobo,
      budgetSavingsKobo: Math.max(0, savingsKobo),
      budgetNeedsKobo: sumBudgetTargets(draft),
    });
    return;
  }

  const index = context.budgetCategoryIndex ?? 0;
  const category = BUDGET_CATEGORIES[index];
  if (!category) {
    await showBudgetConfirm(
      phone,
      user,
      sessionId,
      draft,
      context.budgetScope ?? "personal",
      context.budgetHouseholdId,
      context
    );
    return;
  }

  draft[category] = parsed === "skip" ? 0 : parsed;
  const nextIndex = index + 1;
  await promptBudgetCategory(
    phone,
    user,
    sessionId,
    draft,
    nextIndex,
    context.budgetScope ?? "personal",
    context.budgetHouseholdId,
    context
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

  if (input === MENU_ACTIONS.BUDGET_SET) {
    if (context.budgetScope === "household" && context.budgetHouseholdId) {
      await beginHouseholdBudgetSetup(phone, user, sessionId, context.budgetHouseholdId);
    } else {
      await sendTierMenu(phone, user, sessionId);
    }
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FLEX_ACCEPT || input === MENU_ACTIONS.BUDGET_CONFIRM_YES) {
    const draft = draftFromContext(context);
    const meta = planMetaFromContext(context);
    const total = BUDGET_CATEGORIES.reduce((s, k) => s + draft[k], 0);
    if (context.budgetScope === "household" && context.budgetHouseholdId) {
      await upsertHouseholdMonthlyBudget(context.budgetHouseholdId, draft, new Date(), meta);
      await resetSession(sessionId);
      await sendText(phone, t(lang, "householdBudgetSaved", { total: formatNaira(total) }));
      if (meta.tier === "FLEX_502020" && meta.savingsKobo > 0) {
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
    if (meta.tier === "FLEX_502020" && meta.savingsKobo > 0) {
      await sendText(phone, t(lang, "budgetSavingsGoalSet", { savings: formatNaira(meta.savingsKobo) }));
    }
    await sendBudgetSummaryToUser(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FLEX_ADJUST) {
    const draft = draftFromContext(context);
    await beginBudgetSetup(phone, user, sessionId, draft, {
      budgetTier: context.budgetTier,
      budgetIncomeKobo: context.budgetIncomeKobo,
      budgetNeedsKobo: context.budgetNeedsKobo,
      budgetWantsKobo: context.budgetWantsKobo,
      budgetSavingsKobo: context.budgetSavingsKobo,
    });
    return;
  }

  const draft = draftFromContext(context);
  await showBudgetConfirm(
    phone,
    user,
    sessionId,
    draft,
    context.budgetScope ?? "personal",
    context.budgetHouseholdId,
    context
  );
}
