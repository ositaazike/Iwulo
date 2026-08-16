import { ConversationState, HouseholdRole, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { getSession, resetSession, updateSession } from "../db/session.js";
import {
  formatHouseholdBudgetSummaryText,
  getHouseholdBudgetStatus,
} from "../services/budget.js";
import {
  HouseholdError,
  createHousehold,
  extractHouseholdNameFromUtterance,
  extractInviteCode,
  getUserHouseholdMembership,
  joinHouseholdByCode,
  leaveHousehold,
  memberDisplayName,
  renameHousehold,
  suggestHouseholdNames,
  transferHouseholdAdmin,
} from "../services/household.js";
import { parseAmountToKobo, formatNaira } from "../utils/helpers.js";
import {
  addHouseholdContribution,
  contributorLabel,
  listMonthContributions,
} from "../services/household-contribution.js";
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

export async function sendHouseWalletHome(phone: string, user: User) {
  const lang = langOf(user);
  const session = await getSession(user.id);
  await resetSession(session.id);
  const membership = await getUserHouseholdMembership(user.id);

  if (!membership) {
    await sendButtons(phone, t(lang, "householdWalletStart"), [
      { id: MENU_ACTIONS.BUDGET_FAMILY_CREATE, title: t(lang, "householdCreateAction") },
      { id: MENU_ACTIONS.BUDGET_FAMILY_JOIN, title: t(lang, "householdJoinAction") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return;
  }

  await sendButtons(
    phone,
    t(lang, "householdWalletHome", {
      name: membership.household.name,
      wallet: formatNaira(membership.household.walletBalanceKobo),
      personal: formatNaira(user.walletBalanceKobo),
    }),
    [
      { id: MENU_ACTIONS.BUDGET_FAMILY_CONTRIBUTE, title: t(lang, "householdWalletAddAction") },
      { id: MENU_ACTIONS.BUY_ELECTRICITY, title: t(lang, "householdWalletPayAction") },
      { id: MENU_ACTIONS.BUDGET_FAMILY_INVITE, title: t(lang, "householdInviteAction") },
    ]
  );
}

export async function sendHouseholdBudgetMenu(phone: string, user: User) {
  const lang = langOf(user);
  const membership = await getUserHouseholdMembership(user.id);

  if (!membership) {
    await sendHouseWalletHome(phone, user);
    return;
  }

  const isAdmin = membership.role === HouseholdRole.ADMIN;
  const rows: Array<{ id: string; title: string; description: string }> = [
    {
      id: MENU_ACTIONS.HOUSEHOLD_VIEW_LEDGER,
      title: t(lang, "householdLedgerAction"),
      description: t(lang, "householdLedgerActionDesc"),
    },
    {
      id: MENU_ACTIONS.BUDGET_FAMILY_BILLS,
      title: t(lang, "householdBillsAction"),
      description: t(lang, "householdBillsDesc"),
    },
  ];

  if (isAdmin) {
    rows.push({
      id: MENU_ACTIONS.BUDGET_FAMILY_RENAME,
      title: t(lang, "householdRenameAction"),
      description: t(lang, "householdRenameDesc"),
    });
    if (membership.household.members.length > 1) {
      rows.push({
        id: MENU_ACTIONS.BUDGET_FAMILY_TRANSFER,
        title: t(lang, "householdTransferAction"),
        description: t(lang, "householdTransferDesc"),
      });
    }
  }

  rows.push({
    id: MENU_ACTIONS.BUDGET_FAMILY_LEAVE,
    title: t(lang, "householdLeaveAction"),
    description: t(lang, "householdLeaveDesc"),
  });
  rows.push({
    id: MENU_ACTIONS.BUDGET_FAMILY_MENU,
    title: t(lang, "householdContributeAction"),
    description: t(lang, "householdContributeDesc"),
  });

  await sendList(
    phone,
    t(lang, "householdMenuPrompt", {
      name: membership.household.name,
      wallet: formatNaira(membership.household.walletBalanceKobo),
    }),
    t(lang, "getStarted"),
    [{ title: t(lang, "householdSection"), rows }]
  );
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

  if (input === MENU_ACTIONS.BUDGET_FAMILY_MENU || input === MENU_ACTIONS.HOUSEHOLD_MENU) {
    await sendHouseWalletHome(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.HOUSEHOLD_WALLET_MORE) {
    await sendHouseholdBudgetMenu(phone, user);
    return;
  }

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
    const { sendHouseholdInviteShare } = await import("../services/household-invite.js");
    await sendHouseholdInviteShare(phone, lang, {
      familyName: membership.household.name,
      inviteCode: membership.household.inviteCode,
    });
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
        await beginAdminTransfer(phone, user, sessionId);
        return;
      } else {
        await sendText(phone, t(lang, "householdNotMember"));
      }
    }
    await resetSession(sessionId);
    await sendBudgetMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_TRANSFER) {
    await beginAdminTransfer(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_CONTRIBUTE) {
    await beginContribute(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_BILLS) {
    const bills = await import("./household-bills-router.js");
    await bills.sendHouseholdBillsMenu(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.BUDGET_FAMILY_MENU) {
    await sendHouseWalletHome(phone, user);
    return;
  }

  await sendHouseWalletHome(phone, user);
}

export async function beginAdminTransfer(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);
  const membership = await getUserHouseholdMembership(user.id);
  if (!membership || membership.role !== HouseholdRole.ADMIN) {
    await sendText(phone, t(lang, "householdAdminOnly"));
    await sendHouseholdBudgetMenu(phone, user);
    return;
  }

  const others = membership.household.members.filter((m) => m.userId !== user.id);
  if (others.length === 0) {
    await sendText(phone, t(lang, "householdTransferNoMembers"));
    await sendHouseholdBudgetMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.BUDGET_MENU,
    context: {},
  });

  await sendList(phone, t(lang, "householdTransferPrompt"), t(lang, "getStarted"), [
    {
      title: t(lang, "householdSection"),
      rows: others.slice(0, 9).map((m) => {
        const name = memberDisplayName(m.user.displayName, m.user.phone);
        return {
          id: `${MENU_ACTIONS.HOUSEHOLD_TRANSFER_PREFIX}${m.userId}`,
          title: name.slice(0, 24),
          description: t(lang, "householdTransferMakeAdmin"),
        };
      }),
    },
  ]);
}

export async function handleAdminTransferPick(
  phone: string,
  user: User,
  sessionId: string,
  input: string
) {
  const lang = langOf(user);
  const toUserId = input.slice(MENU_ACTIONS.HOUSEHOLD_TRANSFER_PREFIX.length);
  const before = await getUserHouseholdMembership(user.id);
  const familyName = before?.household.name ?? "your family";
  try {
    const next = await transferHouseholdAdmin(user.id, toUserId);
    const name = memberDisplayName(next?.user.displayName, next?.user.phone);
    await sendText(phone, t(lang, "householdTransferred", { name }));
    if (next?.user.phone) {
      try {
        await sendText(
          next.user.phone,
          t(getUserLanguage(next.user), "householdTransferReceived", {
            name: familyName,
          })
        );
      } catch {
        /* best-effort */
      }
    }
  } catch (err) {
    if (err instanceof HouseholdError) {
      await sendText(phone, t(lang, "householdTransferFailed"));
    } else {
      await sendText(phone, t(lang, "errorGeneric"));
    }
  }
  await resetSession(sessionId);
  await sendHouseholdBudgetMenu(phone, user);
}

export async function beginContribute(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);
  const membership = await getUserHouseholdMembership(user.id);
  if (!membership) {
    await sendHouseholdBudgetMenu(phone, user);
    return;
  }

  const { rows, year, month } = await listMonthContributions(membership.householdId);
  const total = rows.reduce((s, r) => s + r.amountKobo, 0);
  const lines =
    rows.length === 0
      ? t(lang, "householdContributeNoneYet")
      : rows
          .slice(0, 5)
          .map((r) =>
            t(lang, "householdContributeLine", {
              name: contributorLabel(r.contributor),
              amount: formatNaira(r.amountKobo),
            })
          )
          .join("\n");

  await updateSession(sessionId, {
    state: ConversationState.HOUSEHOLD_CONTRIBUTE_AMOUNT,
    context: { budgetHouseholdId: membership.householdId },
  });

  await sendText(
    phone,
    t(lang, "householdContributePrompt", {
      name: membership.household.name,
      month: `${year}-${String(month).padStart(2, "0")}`,
      total: formatNaira(total),
      wallet: formatNaira(membership.household.walletBalanceKobo),
      personal: formatNaira(user.walletBalanceKobo),
      lines,
    })
  );
}

export async function handleContributeAmount(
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

  if (input === MENU_ACTIONS.FUND_WALLET) {
    const router = await import("./router.js");
    await router.handleFundWalletFlow(phone, user, sessionId);
    return;
  }

  const amountKobo = (() => {
    const kMatch = input.match(/^₦?\s*([\d,]+(?:\.\d+)?)\s*k\b/i);
    if (kMatch) {
      const naira = parseFloat(kMatch[1].replace(/,/g, "")) * 1000;
      if (!Number.isFinite(naira) || naira < 100) return null;
      return Math.round(naira * 100);
    }
    return parseAmountToKobo(input);
  })();
  if (amountKobo == null || amountKobo < 100_00) {
    await sendText(phone, t(lang, "householdContributeInvalid"));
    return;
  }

  try {
    const result = await addHouseholdContribution({ userId: user.id, amountKobo });
    await resetSession(sessionId);
    await sendText(
      phone,
      t(lang, "householdContributeSaved", {
        amount: formatNaira(amountKobo),
        total: formatNaira(result.incomeKobo),
        wallet: formatNaira(result.walletBalanceKobo),
        name: result.householdName,
      })
    );

    for (const member of (await getUserHouseholdMembership(user.id))?.household.members ?? []) {
      if (member.userId === user.id) continue;
      try {
        await sendText(
          member.user.phone,
          t(getUserLanguage(member.user), "householdContributePartner", {
            payer: contributorLabel(user),
            amount: formatNaira(amountKobo),
            name: result.householdName,
          })
        );
      } catch {
        /* best-effort */
      }
    }

    await sendHouseWalletHome(phone, user);
  } catch (err) {
    if (err instanceof HouseholdError) {
      if (err.code === "INSUFFICIENT_WALLET") {
        await sendButtons(
          phone,
          t(lang, "householdContributeNeedFunds", {
            personal: formatNaira(user.walletBalanceKobo),
            amount: formatNaira(amountKobo),
          }),
          [
            { id: MENU_ACTIONS.FUND_WALLET, title: t(lang, "fundWalletFirst") },
            { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
          ]
        );
        return;
      }
      await sendText(phone, t(lang, "householdContributeInvalid"));
      return;
    }
    await sendText(phone, t(lang, "errorGeneric"));
  }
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
    const { sendHouseholdInviteShare } = await import("../services/household-invite.js");
    await sendHouseholdInviteShare(phone, lang, {
      familyName: household.name,
      inviteCode: household.inviteCode,
    });
    await sendHouseWalletHome(phone, user);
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

  const code = extractInviteCode(input) ?? input.replace(/^join\s+/i, "").trim();
  try {
    const membership = await joinHouseholdByCode(user.id, code);
    await resetSession(sessionId);
    await sendText(
      phone,
      t(lang, "householdJoined", {
        name: membership.household.name,
      })
    );
    await sendHouseWalletHome(phone, user);
  } catch (err) {
    if (err instanceof HouseholdError) {
      if (err.code === "ALREADY_IN_HOUSEHOLD") {
        await sendText(phone, t(lang, "householdAlreadyMember"));
        await resetSession(sessionId);
        await sendHouseWalletHome(phone, user);
        return;
      }
      await sendText(phone, t(lang, "householdInvalidCode"));
      await sendText(phone, t(lang, "householdEnterCode"));
      return;
    }
    await sendText(phone, t(lang, "errorGeneric"));
  }
}
