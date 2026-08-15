import { ConversationState, HouseholdRole, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { resetSession, updateSession } from "../db/session.js";
import {
  HouseholdError,
  getUserHouseholdMembership,
  memberDisplayName,
} from "../services/household.js";
import {
  billAssigneeLabel,
  createHouseholdBill,
  listActiveHouseholdBills,
} from "../services/household-bills.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { MENU_ACTIONS } from "./states.js";
import { sendHouseholdBudgetMenu } from "./household-budget-router.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

export async function sendHouseholdBillsMenu(
  phone: string,
  user: User,
  sessionId: string
) {
  const lang = langOf(user);
  const membership = await getUserHouseholdMembership(user.id);
  if (!membership || membership.role !== HouseholdRole.ADMIN) {
    await sendText(phone, t(lang, "householdAdminOnly"));
    await sendHouseholdBudgetMenu(phone, user);
    return;
  }

  const bills = await listActiveHouseholdBills(membership.householdId);
  const lines =
    bills.length === 0
      ? t(lang, "householdBillsNone")
      : bills
          .map((b) =>
            t(lang, "householdBillsLine", {
              label: b.label,
              day: String(b.dueDay),
              assignee: billAssigneeLabel(b.assignee),
            })
          )
          .join("\n");

  await sendText(
    phone,
    t(lang, "householdBillsHeader", {
      name: membership.household.name,
      lines,
    })
  );

  await sendButtons(phone, t(lang, "householdBillsPrompt"), [
    { id: MENU_ACTIONS.HOUSEHOLD_BILL_ADD, title: t(lang, "householdBillAddAction") },
    { id: MENU_ACTIONS.BUDGET_FAMILY_MENU, title: t(lang, "householdBackAction") },
    { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
  ]);

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_MENU,
    context: { budgetHouseholdId: membership.householdId },
  });
}

export async function beginAddBill(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);
  const membership = await getUserHouseholdMembership(user.id);
  if (!membership || membership.role !== HouseholdRole.ADMIN) {
    await sendText(phone, t(lang, "householdAdminOnly"));
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.HOUSEHOLD_BILL_LABEL,
    context: { budgetHouseholdId: membership.householdId },
  });
  await sendText(phone, t(lang, "householdBillEnterLabel"));
}

export async function handleBillLabel(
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

  if (input.length < 2) {
    await sendText(phone, t(lang, "householdBillEnterLabel"));
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.HOUSEHOLD_BILL_DUE_DAY,
    context: { ...context, householdBillLabel: input.slice(0, 48) },
  });
  await sendText(phone, t(lang, "householdBillEnterDueDay"));
}

export async function handleBillDueDay(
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

  const dueDay = Number.parseInt(input.replace(/\D/g, ""), 10);
  if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 28) {
    await sendText(phone, t(lang, "householdBillInvalidDueDay"));
    return;
  }

  const membership = await getUserHouseholdMembership(user.id);
  if (!membership) {
    await resetSession(sessionId);
    await sendHouseholdBudgetMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.HOUSEHOLD_BILL_ASSIGN,
    context: {
      ...context,
      householdBillDueDay: dueDay,
      budgetHouseholdId: membership.householdId,
    },
  });

  const members = membership.household.members;
  await sendList(phone, t(lang, "householdBillAssignPrompt"), t(lang, "getStarted"), [
    {
      title: t(lang, "householdSection"),
      rows: [
        {
          id: `${MENU_ACTIONS.HOUSEHOLD_BILL_ASSIGN_PREFIX}self`,
          title: t(lang, "householdBillAssignMe"),
          description: t(lang, "householdBillAssignMeDesc"),
        },
        ...members
          .filter((m) => m.userId !== user.id)
          .slice(0, 8)
          .map((m) => {
            const name = memberDisplayName(m.user.displayName, m.user.phone);
            return {
              id: `${MENU_ACTIONS.HOUSEHOLD_BILL_ASSIGN_PREFIX}${m.userId}`,
              title: name.slice(0, 24),
              description: t(lang, "householdBillAssignThem"),
            };
          }),
      ],
    },
  ]);
}

export async function handleBillAssignPick(
  phone: string,
  user: User,
  sessionId: string,
  input: string
) {
  const lang = langOf(user);
  const { getSession, getContext } = await import("../db/session.js");
  const session = await getSession(user.id);
  const context = getContext(session);

  const label = context.householdBillLabel?.trim();
  const dueDay = context.householdBillDueDay;
  if (!label || !dueDay) {
    await beginAddBill(phone, user, sessionId);
    return;
  }

  const raw = input.slice(MENU_ACTIONS.HOUSEHOLD_BILL_ASSIGN_PREFIX.length);
  const assigneeId = raw === "self" ? user.id : raw;

  try {
    const bill = await createHouseholdBill({
      userId: user.id,
      label,
      dueDay,
      assigneeId,
    });
    await resetSession(sessionId);
    await sendText(
      phone,
      t(lang, "householdBillCreated", {
        label: bill.label,
        day: String(bill.dueDay),
        assignee: billAssigneeLabel(bill.assignee),
      })
    );
    if (bill.assigneeId && bill.assigneeId !== user.id && bill.assignee?.phone) {
      try {
        await sendText(
          bill.assignee.phone,
          t(getUserLanguage(bill.assignee), "householdBillAssignedToYou", {
            label: bill.label,
            day: String(bill.dueDay),
            family: (await getUserHouseholdMembership(user.id))?.household.name ?? "family",
          })
        );
      } catch {
        /* best-effort */
      }
    }
  } catch (err) {
    if (err instanceof HouseholdError) {
      await sendText(phone, t(lang, "householdBillCreateFailed"));
    } else {
      await sendText(phone, t(lang, "errorGeneric"));
    }
  }

  await sendHouseholdBudgetMenu(phone, user);
}

/** Handle HOUSEHOLD_BILL_ADD from budget menu buttons. */
export async function tryHandleBillMenuAction(
  phone: string,
  user: User,
  sessionId: string,
  input: string
): Promise<boolean> {
  if (input === MENU_ACTIONS.HOUSEHOLD_BILL_ADD) {
    await beginAddBill(phone, user, sessionId);
    return true;
  }
  if (input === MENU_ACTIONS.HOUSEHOLD_BILL_LIST) {
    await sendHouseholdBillsMenu(phone, user, sessionId);
    return true;
  }
  return false;
}
