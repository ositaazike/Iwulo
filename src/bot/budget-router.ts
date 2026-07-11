import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import {
  BUDGET_CATEGORIES,
  emptyBudgetTargets,
  type BudgetCategory,
  type BudgetTargets,
} from "../constants/budget.js";
import { resetSession, updateSession } from "../db/session.js";
import {
  buildBudgetTargetsFromLastMonth,
  formatBudgetConfirmText,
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
  householdId?: string
) {
  await updateSession(sessionId, {
    state: ConversationState.BUDGET_ENTER_AMOUNT,
    context: {
      budgetDraft: draft,
      budgetCategoryIndex: 0,
      budgetScope: scope,
      budgetHouseholdId: householdId,
    },
  });
  await promptBudgetCategory(phone, user, sessionId, draft, 0, scope, householdId);
}

export async function beginHouseholdBudgetSetup(
  phone: string,
  user: User,
  sessionId: string,
  householdId: string
) {
  await beginBudgetSetupInternal(phone, user, sessionId, emptyBudgetTargets(), "household", householdId);
}

async function beginBudgetSetup(
  phone: string,
  user: User,
  sessionId: string,
  draft: BudgetTargets
) {
  await beginBudgetSetupInternal(phone, user, sessionId, draft, "personal");
}

async function promptBudgetCategory(
  phone: string,
  user: User,
  sessionId: string,
  draft: BudgetTargets,
  index: number,
  scope: "personal" | "household" = "personal",
  householdId?: string
) {
  const lang = langOf(user);
  const category = BUDGET_CATEGORIES[index];
  if (!category) {
    await showBudgetConfirm(phone, user, sessionId, draft, scope, householdId);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_ENTER_AMOUNT,
    context: {
      budgetDraft: draft,
      budgetCategoryIndex: index,
      budgetScope: scope,
      budgetHouseholdId: householdId,
    },
  });

  await sendList(
    phone,
    t(lang, "budgetEnterCategory", { category: categoryLabel(lang, category) }),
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
  householdId?: string
) {
  const lang = langOf(user);
  const status = await getBudgetStatus(user.id);
  status.targets = draft;
  status.totalTargetKobo = BUDGET_CATEGORIES.reduce((sum, key) => sum + draft[key], 0);
  status.hasBudget = status.totalTargetKobo > 0;

  if (status.totalTargetKobo <= 0) {
    await sendText(phone, t(lang, "budgetNothingSet"));
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_CONFIRM,
    context: { budgetDraft: draft, budgetScope: scope, budgetHouseholdId: householdId },
  });

  const heading =
    scope === "household"
      ? `${t(lang, "householdBudgetConfirmHeading")}\n\n${formatBudgetConfirmText(lang, status)}`
      : formatBudgetConfirmText(lang, status);

  await sendButtons(phone, heading, [
    { id: MENU_ACTIONS.BUDGET_CONFIRM_YES, title: t(lang, "budgetSaveAction") },
    { id: MENU_ACTIONS.BUDGET_SET, title: t(lang, "budgetStartOverAction") },
    { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
  ]);
}

function parseBudgetAmount(input: string): number | "skip" | "custom" | null {
  if (input === MENU_ACTIONS.BUDGET_SKIP) return "skip";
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
    await beginBudgetSetup(phone, user, sessionId, emptyBudgetTargets());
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
    const index = context.budgetCategoryIndex ?? 0;
    await promptBudgetCategory(
      phone,
      user,
      sessionId,
      draft,
      index,
      context.budgetScope ?? "personal",
      context.budgetHouseholdId
    );
    return;
  }

  const draft = draftFromContext(context);
  const index = context.budgetCategoryIndex ?? 0;
  const category = BUDGET_CATEGORIES[index];
  if (!category) {
    await showBudgetConfirm(
      phone,
      user,
      sessionId,
      draft,
      context.budgetScope ?? "personal",
      context.budgetHouseholdId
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
    context.budgetHouseholdId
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
      await beginBudgetSetup(phone, user, sessionId, emptyBudgetTargets());
    }
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_CONFIRM_YES) {
    const draft = draftFromContext(context);
    const total = BUDGET_CATEGORIES.reduce((s, k) => s + draft[k], 0);
    if (context.budgetScope === "household" && context.budgetHouseholdId) {
      await upsertHouseholdMonthlyBudget(context.budgetHouseholdId, draft);
      await resetSession(sessionId);
      await sendText(phone, t(lang, "householdBudgetSaved", { total: formatNaira(total) }));
      const household = await import("./household-budget-router.js");
      await household.handleHouseholdBudgetAction(
        phone,
        user,
        sessionId,
        MENU_ACTIONS.BUDGET_FAMILY_VIEW
      );
      return;
    }
    await upsertMonthlyBudget(user.id, draft);
    await resetSession(sessionId);
    await sendText(phone, t(lang, "budgetSaved", { total: formatNaira(total) }));
    await sendBudgetSummaryToUser(phone, user);
    return;
  }

  const draft = draftFromContext(context);
  await showBudgetConfirm(
    phone,
    user,
    sessionId,
    draft,
    context.budgetScope ?? "personal",
    context.budgetHouseholdId
  );
}
