import { ConversationState, type User } from "@prisma/client";
import { getContext, getSession, resetSession, updateSession } from "../db/session.js";
import { parseExpense, ruleBasedParseExpense } from "../services/expense-parser.js";
import {
  confirmPersonalExpense,
  createPersonalExpenseDraft,
  getPersonalExpense,
  getPersonalExpenseBreakdown,
  ignorePersonalExpense,
  updatePersonalExpense,
} from "../services/personal-expense.js";
import { getUserHouseholdMembership } from "../services/household.js";
import { sendButtons, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { MENU_ACTIONS } from "./states.js";

const MONEY_MOVING = /\b(buy|pay|purchase|vend|recharge|fund|transfer|send|sell|electricity|airtime|data|token|meter)\b/i;
const EXPENSE_NOUN = /\b(fuel|petrol|diesel|food|lunch|dinner|breakfast|transport|uber|bolt|bus|fare|groceries?|market|rent|school|fees?|health|hospital|pharmacy|shopping|clothes|salon|barber|internet|wifi|dstv|gotv|water|gas)\b/i;
const EXPLICIT_LOG = /^\s*(log|spent|paid)\b/i;

function inputOf(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function looksLikePersonalExpense(msg: InboundMessage): boolean {
  if (msg.type !== "text" || !msg.text?.trim()) return false;
  const text = msg.text.trim();
  if (MONEY_MOVING.test(text) && !EXPLICIT_LOG.test(text)) return false;
  if (msg.forwarded || EXPLICIT_LOG.test(text)) return true;
  return EXPENSE_NOUN.test(text) && /\d/.test(text);
}

async function sendReview(phone: string, expenseId: string) {
  const expense = await getPersonalExpense(expenseId);
  if (!expense) {
    await sendText(phone, "I couldn't find that expense. Try logging it again.");
    return;
  }
  await sendButtons(
    phone,
    [
      "*Expense found*",
      "",
      `Amount: ${formatNaira(expense.amountKobo)}`,
      `Category: ${expense.category}`,
      "",
      "Save this to your personal ledger?",
    ].join("\n"),
    [
      { id: MENU_ACTIONS.HOUSEHOLD_EXPENSE_ADD, title: "Save expense" },
      { id: MENU_ACTIONS.HOUSEHOLD_EXPENSE_EDIT, title: "Edit amount" },
      { id: MENU_ACTIONS.HOUSEHOLD_EXPENSE_IGNORE, title: "Ignore" },
    ]
  );
}

export async function tryHandlePersonalExpense(msg: InboundMessage, user: User): Promise<boolean> {
  if (!looksLikePersonalExpense(msg)) return false;

  const membership = await getUserHouseholdMembership(user.id);
  if (membership) return false;

  const session = await getSession(user.id);
  if (session.state !== ConversationState.IDLE && session.state !== ConversationState.PROCESSING) {
    return false;
  }

  const raw = msg.text?.trim() ?? "";
  const cleaned = raw.replace(/^\s*log\s+/i, "").trim();
  const parsed = await parseExpense(cleaned);
  if (!parsed || parsed.amountKobo < 100) return false;

  const draft = await createPersonalExpenseDraft({
    userId: user.id,
    amountKobo: parsed.amountKobo,
    category: parsed.category,
    merchant: parsed.merchant,
    note: parsed.note,
    sourceText: raw.slice(0, 500),
    sourceMsgId: msg.id,
  });

  await updateSession(session.id, {
    state: ConversationState.HOUSEHOLD_EXPENSE_REVIEW,
    context: { ...getContext(session), personalExpenseId: draft.id },
  });
  await sendReview(msg.from, draft.id);
  return true;
}

export async function handlePersonalExpenseState(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
) {
  const session = await getSession(user.id);
  const context = getContext(session);
  const expenseId = context.personalExpenseId;
  const input = inputOf(msg);

  if (!expenseId) {
    await resetSession(sessionId);
    return;
  }

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.HOUSEHOLD_EXPENSE_IGNORE) {
    await ignorePersonalExpense(expenseId);
    await sendText(phone, "Expense ignored.");
    await resetSession(sessionId);
    const { sendMainMenuToUser } = await import("./router.js");
    await sendMainMenuToUser(phone, user);
    return;
  }

  if (session.state === ConversationState.HOUSEHOLD_EXPENSE_EDIT_AMOUNT) {
    const parsed = ruleBasedParseExpense(input);
    if (!parsed || parsed.amountKobo < 100) {
      await sendText(phone, "Send the correct amount, for example: 4500");
      return;
    }
    await updatePersonalExpense(expenseId, { amountKobo: parsed.amountKobo });
    await updateSession(sessionId, {
      state: ConversationState.HOUSEHOLD_EXPENSE_REVIEW,
      context,
    });
    await sendReview(phone, expenseId);
    return;
  }

  if (input === MENU_ACTIONS.HOUSEHOLD_EXPENSE_EDIT) {
    await updateSession(sessionId, {
      state: ConversationState.HOUSEHOLD_EXPENSE_EDIT_AMOUNT,
      context,
    });
    await sendText(phone, "What is the correct amount?");
    return;
  }

  if (input === MENU_ACTIONS.HOUSEHOLD_EXPENSE_ADD) {
    const saved = await confirmPersonalExpense(expenseId);
    if (!saved) {
      await sendText(phone, "I couldn't save that expense. Please try again.");
      await resetSession(sessionId);
      return;
    }
    await sendText(phone, `Saved — ${formatNaira(saved.amountKobo)} · ${saved.category}`);
    await resetSession(sessionId);
    const { sendMainMenuToUser } = await import("./router.js");
    await sendMainMenuToUser(phone, user);
    return;
  }

  await sendReview(phone, expenseId);
}

export async function sendPersonalBreakdown(
  phone: string,
  user: User,
  period: "week" | "month"
) {
  const data = await getPersonalExpenseBreakdown(user.id, period);
  if (data.count === 0) {
    await sendText(phone, `*My breakdown — ${data.label}*\n\nNo expenses logged yet.`);
    return;
  }

  const rows = data.byCategory
    .map((row) => `• ${row.category}: ${formatNaira(row.amountKobo)}`)
    .join("\n");

  await sendText(
    phone,
    [
      `*My breakdown — ${data.label}*`,
      "",
      rows,
      "",
      `*Total: ${formatNaira(data.totalKobo)}*`,
      `${data.count} expense${data.count === 1 ? "" : "s"} logged`,
    ].join("\n")
  );
}

export async function sendBreakdownMenu(phone: string) {
  await sendButtons(phone, "*My breakdown*\nChoose a period:", [
    { id: MENU_ACTIONS.BREAKDOWN_WEEK, title: "This week" },
    { id: MENU_ACTIONS.BREAKDOWN_MONTH, title: "This month" },
    { id: MENU_ACTIONS.BACK_TO_MENU, title: "Main menu" },
  ]);
}
