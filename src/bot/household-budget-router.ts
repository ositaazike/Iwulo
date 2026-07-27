import { ConversationState, HouseholdRole, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { resetSession, updateSession } from "../db/session.js";
import {
  formatHouseholdBudgetSummaryText,
  getHouseholdBudgetStatus,
} from "../services/budget.js";
import {
  HouseholdError,
  createHousehold,
  extractHouseholdNameFromUtterance,
  getUserHouseholdMembership,
  joinHouseholdByCode,
  leaveHousehold,
  renameHousehold,
  suggestHouseholdNames,
} from "../services/household.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { MENU_ACTIONS } from "./states.js";
import { beginHouseholdBudgetSetup, sendBudgetMenu } from "./budget-router.js";

const SUGGEST_PREFIX = "hh_name_";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

async function promptNameWithSuggestions(
  phone: string,
  user: User,
  promptKey: "householdEnterName" | "householdRenamePrompt",
  currentName?: string
) {
  const lang = langOf(user);
  const body =
    promptKey === "householdRenamePrompt"
      ? t(lang, promptKey, { name: currentName ?? "" })
      : t(lang, promptKey);

  await sendText(phone, body);

  const suggestions = suggestHouseholdNames(user);
  if (suggestions.length === 0) return;

  await sendList(phone, t(lang, "householdNameSuggestions"), t(lang, "getStarted"), [
    {
      title: t(lang, "householdSection"),
      rows: suggestions.map((name, i) => ({
        id: `${SUGGEST_PREFIX}${i}`,
        title: name.slice(0, 24),
        description: name.slice(0, 72),
      })),
    },
  ]);

  // Stash suggestions on session via a follow-up update by caller if needed —
  // resolve suggestion ids from regenerated list (same order).
}

function resolveSuggestedName(user: User, input: string): string | null {
  if (!input.startsWith(SUGGEST_PREFIX)) return null;
  const idx = Number(input.slice(SUGGEST_PREFIX.length));
  const suggestions = suggestHouseholdNames(user);
  if (!Number.isFinite(idx) || idx < 0 || idx >= suggestions.length) return null;
  return suggestions[idx] ?? null;
}

export async function sendHouseholdBudgetMenu(phone: string, user: User) {
  const lang = langOf(user);
  const membership = await getUserHouseholdMembership(user.id);

  if (!membership) {
    await sendList(phone, t(lang, "householdIntro"), t(lang, "getStarted"), [
      {
        title: t(lang, "householdSection"),
        rows: [
          {
            id: MENU_ACTIONS.BUDGET_FAMILY_CREATE,
            title: t(lang, "householdCreateAction"),
            description: t(lang, "householdCreateDesc"),
          },
          {
            id: MENU_ACTIONS.BUDGET_FAMILY_JOIN,
            title: t(lang, "householdJoinAction"),
            description: t(lang, "householdJoinDesc"),
          },
          { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu"), description: t(lang, "menuDescMainMenu") },
        ],
      },
    ]);
    return;
  }

  const isAdmin = membership.role === HouseholdRole.ADMIN;
  const rows: Array<{ id: string; title: string; description: string }> = [
    {
      id: MENU_ACTIONS.BUDGET_FAMILY_VIEW,
      title: t(lang, "householdViewAction"),
      description: membership.household.name.slice(0, 24),
    },
    {
      id: MENU_ACTIONS.BUDGET_FAMILY_INVITE,
      title: t(lang, "householdInviteAction"),
      description: t(lang, "householdInviteDesc"),
    },
  ];

  if (isAdmin) {
    rows.push({
      id: MENU_ACTIONS.BUDGET_FAMILY_SET,
      title: t(lang, "householdSetBudgetAction"),
      description: t(lang, "householdSetBudgetDesc"),
    });
    rows.push({
      id: MENU_ACTIONS.BUDGET_FAMILY_RENAME,
      title: t(lang, "householdRenameAction"),
      description: t(lang, "householdRenameDesc"),
    });
  }

  rows.push({
    id: MENU_ACTIONS.BUDGET_FAMILY_LEAVE,
    title: t(lang, "householdLeaveAction"),
    description: t(lang, "householdLeaveDesc"),
  });

  await sendList(phone, t(lang, "householdMenuPrompt", { name: membership.household.name }), t(lang, "getStarted"), [
    { title: t(lang, "householdSection"), rows },
  ]);
}

export async function beginHouseholdRename(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);
  const membership = await getUserHouseholdMembership(user.id);
  if (!membership) {
    await sendHouseholdBudgetMenu(phone, user);
    return;
  }
  if (membership.role !== HouseholdRole.ADMIN) {
    await sendText(phone, t(lang, "householdRenameNeedAdmin"));
    await sendHouseholdBudgetMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_HOUSEHOLD_NAME,
    context: { householdRename: true, budgetHouseholdId: membership.householdId },
  });
  await promptNameWithSuggestions(phone, user, "householdRenamePrompt", membership.household.name);
}

/** Apply a rename from natural language or menu; returns true if handled. */
export async function applyHouseholdRename(
  phone: string,
  user: User,
  sessionId: string,
  rawName: string
): Promise<boolean> {
  const lang = langOf(user);
  const name =
    resolveSuggestedName(user, rawName) ??
    extractHouseholdNameFromUtterance(rawName) ??
    rawName.trim();

  if (!name || name.length < 2) {
    await beginHouseholdRename(phone, user, sessionId);
    return true;
  }

  try {
    const household = await renameHousehold(user.id, name);
    await resetSession(sessionId);
    await sendText(phone, t(lang, "householdRenamed", { name: household.name }));
    await sendHouseholdBudgetMenu(phone, user);
    return true;
  } catch (err) {
    if (err instanceof HouseholdError) {
      if (err.code === "NOT_IN_HOUSEHOLD") {
        await sendText(phone, t(lang, "householdNotMember"));
        await sendHouseholdBudgetMenu(phone, user);
        return true;
      }
      if (err.code === "NOT_ADMIN") {
        await sendText(phone, t(lang, "householdRenameNeedAdmin"));
        return true;
      }
      if (err.code === "NAME_REQUIRED") {
        await beginHouseholdRename(phone, user, sessionId);
        return true;
      }
    }
    await sendText(phone, t(lang, "errorGeneric"));
    return true;
  }
}

export async function handleHouseholdBudgetAction(
  phone: string,
  user: User,
  sessionId: string,
  input: string
) {
  const lang = langOf(user);

  if (input === MENU_ACTIONS.BUDGET_FAMILY_CREATE) {
    await updateSession(sessionId, {
      state: ConversationState.BUDGET_HOUSEHOLD_NAME,
      context: {},
    });
    await promptNameWithSuggestions(phone, user, "householdEnterName");
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_RENAME) {
    await beginHouseholdRename(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_JOIN) {
    await updateSession(sessionId, {
      state: ConversationState.BUDGET_HOUSEHOLD_JOIN,
      context: {},
    });
    await sendText(phone, t(lang, "householdEnterCode"));
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_VIEW) {
    const membership = await getUserHouseholdMembership(user.id);
    if (!membership) {
      await sendHouseholdBudgetMenu(phone, user);
      return;
    }
    const status = await getHouseholdBudgetStatus(membership.householdId);
    await sendButtons(phone, formatHouseholdBudgetSummaryText(lang, status), [
      { id: MENU_ACTIONS.BUDGET_FAMILY_MENU, title: t(lang, "householdBackAction") },
      { id: MENU_ACTIONS.BUDGET_PLANNER, title: t(lang, "budgetPlanner") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_INVITE) {
    const membership = await getUserHouseholdMembership(user.id);
    if (!membership) {
      await sendHouseholdBudgetMenu(phone, user);
      return;
    }
    await sendText(
      phone,
      t(lang, "householdInviteMessage", {
        name: membership.household.name,
        code: membership.household.inviteCode,
      })
    );
    await sendButtons(phone, t(lang, "householdInviteShareHint"), [
      { id: MENU_ACTIONS.BUDGET_FAMILY_VIEW, title: t(lang, "householdViewAction") },
      { id: MENU_ACTIONS.BUDGET_FAMILY_MENU, title: t(lang, "householdBackAction") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_SET) {
    const membership = await getUserHouseholdMembership(user.id);
    if (!membership || membership.role !== HouseholdRole.ADMIN) {
      await sendText(phone, t(lang, "householdAdminOnly"));
      await sendHouseholdBudgetMenu(phone, user);
      return;
    }
    await beginHouseholdBudgetSetup(phone, user, sessionId, membership.householdId);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_LEAVE) {
    try {
      await leaveHousehold(user.id);
      await sendText(phone, t(lang, "householdLeft"));
    } catch (err) {
      if (err instanceof HouseholdError && err.code === "ADMIN_CANNOT_LEAVE") {
        await sendText(phone, t(lang, "householdAdminLeaveBlocked"));
      } else {
        await sendText(phone, t(lang, "householdNotMember"));
      }
    }
    await resetSession(sessionId);
    await sendBudgetMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_MENU) {
    await sendHouseholdBudgetMenu(phone, user);
    return;
  }

  await sendHouseholdBudgetMenu(phone, user);
}

export async function handleHouseholdName(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext = {}
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  const renaming = Boolean(context.householdRename);
  const resolved =
    resolveSuggestedName(user, input) ??
    extractHouseholdNameFromUtterance(input) ??
    input;

  if (renaming) {
    await applyHouseholdRename(phone, user, sessionId, resolved);
    return;
  }

  try {
    const household = await createHousehold(user.id, resolved);
    await resetSession(sessionId);
    await sendText(
      phone,
      t(lang, "householdCreated", {
        name: household.name,
        code: household.inviteCode,
      })
    );
    await sendHouseholdBudgetMenu(phone, user);
  } catch (err) {
    if (err instanceof HouseholdError) {
      if (err.code === "ALREADY_IN_HOUSEHOLD") {
        // Comfortable chat path: if they're already in a family, treat as rename
        await applyHouseholdRename(phone, user, sessionId, resolved);
        return;
      }
      await promptNameWithSuggestions(phone, user, "householdEnterName");
    } else {
      await sendText(phone, t(lang, "errorGeneric"));
    }
  }
}

export async function handleHouseholdJoin(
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

  const code = input.replace(/^join\s+/i, "").trim();
  try {
    const membership = await joinHouseholdByCode(user.id, code);
    await resetSession(sessionId);
    await sendText(
      phone,
      t(lang, "householdJoined", {
        name: membership.household.name,
      })
    );
    await sendHouseholdBudgetMenu(phone, user);
  } catch (err) {
    if (err instanceof HouseholdError) {
      if (err.code === "ALREADY_IN_HOUSEHOLD") {
        await sendText(phone, t(lang, "householdAlreadyMember"));
        await resetSession(sessionId);
        await sendHouseholdBudgetMenu(phone, user);
        return;
      }
      await sendText(phone, t(lang, "householdInvalidCode"));
      await sendText(phone, t(lang, "householdEnterCode"));
      return;
    }
    await sendText(phone, t(lang, "errorGeneric"));
  }
}
