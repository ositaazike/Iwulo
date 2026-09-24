import {
  ConversationState,
  HouseholdExpenseVisibility,
  type User,
} from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { getContext, getSession, resetSession, updateSession } from "../db/session.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import {
  sendButtons,
  sendText,
  type InboundMessage,
} from "../services/whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { firstNameFromProfile } from "../utils/greeting.js";
import { getUserHouseholdMembership } from "../services/household.js";
import { parseExpense, ruleBasedParseExpense } from "../services/expense-parser.js";
import {
  confirmExpense,
  createExpenseDraft,
  getExpenseWithHousehold,
  ignoreExpense,
  listRecentExpenses,
  toggleExpenseVisibility,
  updateExpenseDraft,
} from "../services/household-expense.js";
import { MENU_ACTIONS } from "./states.js";

const IDLE_STATES: ConversationState[] = [
  ConversationState.IDLE,
  ConversationState.PROCESSING,
];

const LOG_KEYWORD = /^\s*log\b/i;
const EXPENSE_SIGNAL = /(₦|ngn|naira|\bn\d|\d)/i;
const EXPENSE_VERB = /\b(paid|spent|bought|cost|charged|debited|log|logged)\b/i;
const EXPENSE_NOUN = /\b(fuel|petrol|diesel|food|lunch|dinner|breakfast|transport|uber|bolt|bus|fare|groceries?|market|rent|school|fees?|health|hospital|pharmacy|shopping|clothes|salon|barber|internet|wifi|dstv|gotv|water|gas)\b/i;
const MONEY_MOVING = /\b(buy|purchase|vend|recharge|fund|transfer|sell|electricity|airtime|data|token|meter)\b/i;

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function payerLabel(user: { displayName?: string | null; kycFirstName?: string | null } | null | undefined): string {
  if (!user) return "you";
  return (
    firstNameFromProfile(user.displayName ?? undefined) ??
    user.kycFirstName ??
    "you"
  );
}

/**
 * Cheap heuristic: is this message worth trying to parse as an expense?
 * Exported so the offline test script can exercise it without hitting the DB.
 */
export function shouldConsider(msg: InboundMessage): boolean {
  if (msg.type !== "text") return false;
  const text = msg.text?.trim();
  if (!text) return false;
  if (msg.forwarded) return true;
  if (LOG_KEYWORD.test(text)) return true;
  if (MONEY_MOVING.test(text) && !EXPENSE_VERB.test(text)) return false;
  return EXPENSE_SIGNAL.test(text) && (EXPENSE_VERB.test(text) || EXPENSE_NOUN.test(text));
}

function stripLogPrefix(text: string): string {
  return text.replace(/^\s*log\s+/i, "").trim();
}

function visibilityLabel(lang: Language, visibility: HouseholdExpenseVisibility): string {
  return t(
    lang,
    visibility === HouseholdExpenseVisibility.SHARED
      ? "householdExpenseVisibilityShared"
      : "householdExpenseVisibilityPrivate"
  );
}

function toggleActionLabel(lang: Language, visibility: HouseholdExpenseVisibility): string {
  return t(
    lang,
    visibility === HouseholdExpenseVisibility.SHARED
      ? "householdExpenseTogglePrivateThis"
      : "householdExpenseToggleShareThis"
  );
}

async function sendReviewCard(
  phone: string,
  user: User,
  expenseId: string
): Promise<void> {
  const lang = langOf(user);
  const expense = await getExpenseWithHousehold(expenseId);
  if (!expense) {
    await sendText(phone, t(lang, "householdExpenseNotFound"));
    return;
  }

  const body = [
    t(lang, "householdExpenseFoundTitle"),
    "",
    t(lang, "householdExpenseCardBody", {
      amount: formatNaira(expense.amountKobo),
      category: expense.category,
      payer: payerLabel(expense.payer),
      visibility: visibilityLabel(lang, expense.visibility),
    }),
    "",
    t(lang, "householdExpenseCardHint"),
  ].join("\n");

  await sendButtons(phone, body, [
    { id: MENU_ACTIONS.HOUSEHOLD_EXPENSE_ADD, title: t(lang, "householdExpenseAddAction") },
    { id: MENU_ACTIONS.HOUSEHOLD_EXPENSE_EDIT, title: t(lang, "householdExpenseEditAction") },
    { id: MENU_ACTIONS.HOUSEHOLD_EXPENSE_IGNORE, title: t(lang, "householdExpenseIgnoreAction") },
  ]);

  await sendButtons(phone, toggleActionLabel(lang, expense.visibility), [
    {
      id: MENU_ACTIONS.HOUSEHOLD_EXPENSE_TOGGLE_PRIVATE,
      title: toggleActionLabel(lang, expense.visibility),
    },
  ]);
}

/**
 * Attempt to interpret an inbound message as a household expense.
 * Returns true when we handled the message (either by showing the review
 * card or telling the user they need a household).
 */
export async function tryHandleForwardedExpense(
  msg: InboundMessage,
  user: User
): Promise<boolean> {
  if (!shouldConsider(msg)) return false;

  const session = await getSession(user.id);
  if (!IDLE_STATES.includes(session.state)) return false;

  const membership = await getUserHouseholdMembership(user.id);
  if (!membership) {
    // Only nudge when the intent is obvious (forwarded or `log` command) to avoid noise.
    if (msg.forwarded || LOG_KEYWORD.test(msg.text ?? "")) {
      const lang = langOf(user);
      await sendText(phone(user, msg), t(lang, "householdExpenseNeedHousehold"));
      return true;
    }
    return false;
  }

  const rawText = msg.text?.trim();
  if (!rawText) return false;

  const cleaned = LOG_KEYWORD.test(rawText) ? stripLogPrefix(rawText) : rawText;

  // Fast path first — if it clearly looks like an expense, use the rule-based
  // parser directly to avoid an LLM round-trip. LLM fallback runs only when
  // the rule parser fails or is low-confidence.
  const parsed = await parseExpense(cleaned);
  if (!parsed || parsed.amountKobo < 100) {
    // Silent no-op for ambiguous inputs unless the user was explicit.
    if (msg.forwarded || LOG_KEYWORD.test(rawText)) {
      const lang = langOf(user);
      await sendText(phone(user, msg), t(lang, "householdExpenseNotFound"));
      return true;
    }
    return false;
  }

  const draft = await createExpenseDraft({
    householdId: membership.householdId,
    payerId: user.id,
    amountKobo: parsed.amountKobo,
    category: parsed.category,
    merchant: parsed.merchant,
    note: parsed.note ?? rawText.slice(0, 200),
    sourceText: rawText.slice(0, 500),
    sourceMsgId: msg.id,
  });

  await updateSession(session.id, {
    state: ConversationState.HOUSEHOLD_EXPENSE_REVIEW,
    context: {
      ...getContext(session),
      householdExpenseId: draft.id,
    },
  });

  await sendReviewCard(msg.from, user, draft.id);
  return true;
}

/**
 * Dispatch for messages received while the session is in a
 * HOUSEHOLD_EXPENSE_* state — button taps, edit replies, cancel.
 */
export async function handleHouseholdExpenseState(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
): Promise<void> {
  const lang = langOf(user);
  const input = getInput(msg);
  const session = await getSession(user.id);
  const context = getContext(session);
  const expenseId = context.householdExpenseId;

  if (input === MENU_ACTIONS.CANCEL) {
    if (expenseId) await ignoreExpense(expenseId);
    await resetSession(sessionId);
    const { sendMainMenuToUser } = await import("./router.js");
    await sendMainMenuToUser(phone, user);
    return;
  }

  if (!expenseId) {
    await sendText(phone, t(lang, "householdExpenseNotFound"));
    await resetSession(sessionId);
    return;
  }

  // Free-text edit responses when the card is waiting on a specific field.
  if (session.state === ConversationState.HOUSEHOLD_EXPENSE_EDIT_AMOUNT) {
    const parsed = ruleBasedParseExpense(input);
    if (!parsed || parsed.amountKobo < 100) {
      await sendText(phone, t(lang, "householdExpensePromptEditAmount"));
      return;
    }
    await updateExpenseDraft(expenseId, { amountKobo: parsed.amountKobo });
    await updateSession(sessionId, {
      state: ConversationState.HOUSEHOLD_EXPENSE_REVIEW,
      context: { ...context, householdExpenseAwaitingAmount: undefined },
    });
    await sendText(phone, t(lang, "householdExpenseUpdated"));
    await sendReviewCard(phone, user, expenseId);
    return;
  }

  if (session.state === ConversationState.HOUSEHOLD_EXPENSE_EDIT_CATEGORY) {
    const category = input.trim().slice(0, 60);
    if (!category) {
      await sendText(phone, t(lang, "householdExpensePromptEditCategory"));
      return;
    }
    await updateExpenseDraft(expenseId, { category });
    await updateSession(sessionId, {
      state: ConversationState.HOUSEHOLD_EXPENSE_REVIEW,
      context: { ...context, householdExpenseAwaitingCategory: undefined },
    });
    await sendText(phone, t(lang, "householdExpenseUpdated"));
    await sendReviewCard(phone, user, expenseId);
    return;
  }

  // Button/list actions on the review card.
  if (input === MENU_ACTIONS.HOUSEHOLD_EXPENSE_ADD) {
    const confirmed = await confirmExpense(expenseId);
    if (!confirmed) {
      await sendText(phone, t(lang, "householdExpenseNotFound"));
      await resetSession(sessionId);
      return;
    }
    await sendText(
      phone,
      t(lang, "householdExpenseAdded", {
        amount: formatNaira(confirmed.amountKobo),
        category: confirmed.category,
      })
    );
    if (confirmed.visibility === HouseholdExpenseVisibility.SHARED) {
      await notifyHouseholdPartners(user, confirmed.id);
    }
    await resetSession(sessionId);
    const { sendMainMenuToUser } = await import("./router.js");
    await sendMainMenuToUser(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.HOUSEHOLD_EXPENSE_IGNORE) {
    await ignoreExpense(expenseId);
    await sendText(phone, t(lang, "householdExpenseIgnored"));
    await resetSession(sessionId);
    const { sendMainMenuToUser } = await import("./router.js");
    await sendMainMenuToUser(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.HOUSEHOLD_EXPENSE_TOGGLE_PRIVATE) {
    await toggleExpenseVisibility(expenseId);
    await sendReviewCard(phone, user, expenseId);
    return;
  }

  if (input === MENU_ACTIONS.HOUSEHOLD_EXPENSE_EDIT) {
    await updateSession(sessionId, {
      state: ConversationState.HOUSEHOLD_EXPENSE_EDIT_AMOUNT,
      context: { ...context, householdExpenseAwaitingAmount: true },
    });
    await sendText(phone, t(lang, "householdExpensePromptEditAmount"));
    return;
  }

  // Unknown reply while reviewing — re-send the card so the user has options.
  await sendReviewCard(phone, user, expenseId);
}

/**
 * Broadcast a short notification to every OTHER member of the household
 * when an expense is confirmed as SHARED.
 */
export async function notifyHouseholdPartners(
  payer: User,
  expenseId: string,
  opts?: { verb?: "logged" | "paid" }
): Promise<void> {
  const expense = await getExpenseWithHousehold(expenseId);
  if (!expense) return;

  const payerName = payerLabel(payer);
  const payerNameForBody =
    payerName === "you" ? "Your partner" : payerName;
  const key =
    opts?.verb === "paid" ? "householdPartnerPaid" : "householdPartnerNotified";

  for (const member of expense.household.members) {
    if (member.userId === payer.id) continue;
    const memberLang = getUserLanguage(member.user);
    try {
      await sendText(
        member.user.phone,
        t(memberLang, key, {
          payer: payerNameForBody,
          amount: formatNaira(expense.amountKobo),
          category: expense.category,
        })
      );
    } catch (err) {
      console.warn("Household partner notify failed for", member.user.phone, err);
    }
  }
}

/**
 * Render the "last N shared expenses" ledger view.
 */
export async function sendHouseholdLedger(phone: string, user: User): Promise<void> {
  const lang = langOf(user);
  const membership = await getUserHouseholdMembership(user.id);
  if (!membership) {
    await sendText(phone, t(lang, "householdExpenseNeedHousehold"));
    return;
  }

  const rows = await listRecentExpenses(membership.householdId, user.id, 10);
  if (rows.length === 0) {
    await sendText(phone, t(lang, "householdLedgerEmpty"));
    return;
  }

  const header = t(lang, "householdLedgerHeader", {
    household: membership.household.name,
    count: String(rows.length),
  });
  const lines = rows.map((row) => {
    const date = row.occurredAt.toLocaleDateString("en-NG", {
      day: "2-digit",
      month: "short",
    });
    const privacy =
      row.visibility === HouseholdExpenseVisibility.PRIVATE ? " · 🔒" : "";
    return t(lang, "householdLedgerRow", {
      date,
      category: row.category,
      amount: formatNaira(row.amountKobo),
      payer: row.payerName ?? "member",
      privacy,
    });
  });

  await sendText(
    phone,
    [header, "", lines.join("\n"), "", t(lang, "householdLedgerFooter")].join("\n")
  );
}

// Fallback for older WhatsApp payloads that don't carry `from` on the
// InboundMessage type (defensive; `msg.from` is required by our type).
function phone(_user: User, msg: InboundMessage): string {
  return msg.from;
}
