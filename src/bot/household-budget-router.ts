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
  getUserHouseholdMembership,
  joinHouseholdByCode,
  leaveHousehold,
} from "../services/household.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { MENU_ACTIONS } from "./states.js";
import { beginHouseholdBudgetSetup, sendBudgetMenu } from "./budget-router.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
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
    await sendText(phone, t(lang, "householdEnterName"));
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

  try {
    const household = await createHousehold(user.id, input);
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
        await sendText(phone, t(lang, "householdAlreadyMember"));
      } else {
        await sendText(phone, t(lang, "householdEnterName"));
      }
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
