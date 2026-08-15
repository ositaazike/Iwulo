import { ConversationState, KycStatus, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { getWalletLimitKobo, kycStatusLabel } from "../constants/kyc.js";
import { resetSession, updateSession } from "../db/session.js";
import { isBusinessAccount } from "../services/account-type.js";
import { provisionBusinessAccount } from "../services/business-provisioning.js";
import { listNigerianBanks } from "../services/paystack.js";
import {
  dobMatches,
  hashBvn,
  isValidAccountNumber,
  isValidBvn,
  lookupBvn,
  markBankVerified,
  markPhoneMatched,
  maskName,
  phonesMatch,
  verifyBankAccountLink,
} from "../services/kyc.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { stepHeader, withTrustFooter } from "./progress-ui.js";
import { BANK_LIST_PREFIX, MENU_ACTIONS } from "./states.js";

const KYC_STEPS = 4;

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function kycScreen(
  lang: Language,
  step: number,
  body: string,
  total: number = KYC_STEPS
): string {
  return withTrustFooter(
    lang,
    `${stepHeader(lang, "kycFlowTitle", step, total)}\n\n${body}`,
    "kycTrustFooter"
  );
}

async function sendBankList(phone: string, user: User, step: number, total: number) {
  const lang = langOf(user);
  const banks = await listNigerianBanks();
  const popularCodes = new Set(["058", "057", "011", "033", "044", "032", "035", "214", "100004", "999992"]);
  const popular = banks.filter((b) => popularCodes.has(b.code));
  const rest = banks.filter((b) => !popularCodes.has(b.code));
  const toRows = (items: typeof banks) =>
    items.slice(0, 10).map((b) => ({
      id: `${BANK_LIST_PREFIX}${b.code}`,
      title: b.name.slice(0, 24),
      description: b.code,
    }));

  const sections = [];
  if (popular.length > 0) {
    sections.push({ title: t(lang, "chooseBank"), rows: toRows(popular) });
  }
  if (rest.length > 0) {
    sections.push({
      title: t(lang, "otherBanks"),
      rows: toRows(rest.slice(0, 10)),
    });
  }

  await sendList(
    phone,
    kycScreen(lang, step, t(lang, "kycLinkBankPrompt"), total),
    t(lang, "chooseBank"),
    sections
  );
}

async function promptBankStep(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  step = 3
) {
  const total = context.kycTotalSteps ?? KYC_STEPS;
  await updateSession(sessionId, {
    state: ConversationState.KYC_SELECT_BANK,
    context: { ...context, kycStep: step, kycTotalSteps: total },
  });
  await sendBankList(phone, user, step, total);
}

async function promptIdentityConfirm(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  step = 2
) {
  const lang = langOf(user);
  const masked = maskName(context.kycFirstName ?? "", context.kycLastName ?? "");
  const total = context.kycTotalSteps ?? KYC_STEPS;
  await updateSession(sessionId, {
    state: ConversationState.KYC_CONFIRM_IDENTITY,
    context: { ...context, kycStep: step, kycTotalSteps: total },
  });
  await sendButtons(
    phone,
    kycScreen(lang, step, t(lang, "kycConfirmIdentity", { name: masked }), total),
    [
      { id: MENU_ACTIONS.KYC_CONFIRM_YES, title: t(lang, "kycYesThatsMe") },
      { id: MENU_ACTIONS.KYC_CONFIRM_NO, title: t(lang, "kycNotMe") },
      { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
    ]
  );
}

export async function startKycFlow(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);

  if (user.kycStatus === KycStatus.BANK_VERIFIED) {
    await sendText(
      phone,
      t(lang, "kycAlreadyVerified", {
        name: user.kycMaskedName ?? "",
        bank: user.kycBankName ?? "",
        limit: formatNaira(getWalletLimitKobo(user.kycStatus)),
      })
    );
    return;
  }

  if (user.kycStatus === KycStatus.PHONE_MATCHED) {
    await updateSession(sessionId, {
      state: ConversationState.KYC_ENTER_BVN,
      context: { kycPhoneMatched: true, kycBankLinkOnly: true, kycStep: 1, kycTotalSteps: 3 },
    });
    await sendText(phone, kycScreen(lang, 1, t(lang, "kycEnterBvnForBank"), 3));
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.KYC_ENTER_BVN,
    context: { kycPhoneMatched: false, kycStep: 1, kycTotalSteps: KYC_STEPS },
  });
  await sendText(phone, kycScreen(lang, 1, t(lang, "kycEnterBvn")));
}

export async function handleKycEnterBvn(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).replace(/\s/g, "");

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (!isValidBvn(input)) {
    const total = context.kycTotalSteps ?? KYC_STEPS;
    await sendText(phone, kycScreen(lang, context.kycStep ?? 1, t(lang, "kycInvalidBvn"), total));
    return;
  }

  await sendText(phone, t(lang, "kycVerifyingBvn"));

  try {
    const resolved = await lookupBvn(input);
    const nextContext: SessionContext = {
      ...context,
      kycBvn: input,
      kycFirstName: resolved.first_name,
      kycLastName: resolved.last_name,
      kycDob: resolved.dob,
      kycPhoneMatched: phonesMatch(user.phone, resolved.mobile),
      kycTotalSteps: context.kycTotalSteps ?? KYC_STEPS,
    };

    if (context.kycBankLinkOnly) {
      if (user.bvnHash && hashBvn(input) !== user.bvnHash) {
        await sendText(phone, t(lang, "kycBvnFailed"));
        return;
      }
      await promptBankStep(phone, user, sessionId, nextContext, 2);
      return;
    }

    if (nextContext.kycPhoneMatched) {
      await promptIdentityConfirm(phone, user, sessionId, nextContext, 2);
      return;
    }

    await updateSession(sessionId, {
      state: ConversationState.KYC_CONFIRM_DOB,
      context: { ...nextContext, kycStep: 2 },
    });
    await sendText(phone, kycScreen(lang, 2, `${t(lang, "kycPhoneMismatch")}\n\n${t(lang, "kycEnterDob")}`));
  } catch (err) {
    console.error("BVN resolve failed:", err);
    await sendText(phone, t(lang, "kycBvnFailed"));
  }
}

export async function handleKycConfirmDob(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (!context.kycDob || !dobMatches(input, context.kycDob)) {
    const total = context.kycTotalSteps ?? KYC_STEPS;
    await sendText(phone, kycScreen(lang, context.kycStep ?? 2, t(lang, "kycDobMismatch"), total));
    return;
  }

  context.kycPhoneMatched = true;
  await promptIdentityConfirm(phone, user, sessionId, context, 3);
}

export async function handleKycConfirmIdentity(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.KYC_CONFIRM_NO) {
    await resetSession(sessionId);
    await sendText(phone, t(lang, "kycCancelled"));
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (input !== MENU_ACTIONS.KYC_CONFIRM_YES) {
    await sendText(phone, t(lang, "kycConfirmPrompt"));
    return;
  }

  if (!context.kycBvn || !context.kycFirstName || !context.kycLastName) {
    await sendText(phone, t(lang, "errorGeneric"));
    await resetSession(sessionId);
    return;
  }

  try {
    await markPhoneMatched(user.id, {
      bvn: context.kycBvn,
      firstName: context.kycFirstName,
      lastName: context.kycLastName,
    });
    await sendText(phone, t(lang, "kycPhoneVerified"));
    const bankStep = (context.kycStep ?? 2) + 1;
    await promptBankStep(phone, user, sessionId, context, bankStep);
  } catch (err) {
    console.error("KYC phone match save failed:", err);
    await sendText(phone, t(lang, "errorGeneric"));
  }
}

export async function handleKycSelectBank(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);
  const step = context.kycStep ?? 3;
  const total = context.kycTotalSteps ?? KYC_STEPS;

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (!input.startsWith(BANK_LIST_PREFIX)) {
    await sendText(phone, t(lang, "selectBankHint"));
    await sendBankList(phone, user, step, total);
    return;
  }

  const bankCode = input.slice(BANK_LIST_PREFIX.length);
  const banks = await listNigerianBanks();
  const bank = banks.find((b) => b.code === bankCode);
  if (!bank) {
    await sendText(phone, t(lang, "invalidBank"));
    await sendBankList(phone, user, step, total);
    return;
  }

  const accountStep = total;
  await updateSession(sessionId, {
    state: ConversationState.KYC_ENTER_ACCOUNT,
    context: {
      ...context,
      kycBankCode: bank.code,
      kycBankName: bank.name,
      kycStep: accountStep,
    },
  });
  await sendText(phone, kycScreen(lang, accountStep, t(lang, "kycEnterAccount", { bank: bank.name }), total));
}

export async function handleKycEnterAccount(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).replace(/\s/g, "");

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (!isValidAccountNumber(input)) {
    const total = context.kycTotalSteps ?? KYC_STEPS;
    const step = context.kycStep ?? total;
    await sendText(phone, kycScreen(lang, step, t(lang, "kycInvalidAccount"), total));
    return;
  }

  if (!context.kycBvn || !context.kycBankCode || !context.kycFirstName || !context.kycLastName) {
    await sendText(phone, t(lang, "errorGeneric"));
    await resetSession(sessionId);
    return;
  }

  await sendText(phone, t(lang, "kycVerifyingBank"));

  try {
    const matched = await verifyBankAccountLink({
      bvn: context.kycBvn,
      accountNumber: input,
      bankCode: context.kycBankCode,
      firstName: context.kycFirstName,
      lastName: context.kycLastName,
    });

    if (!matched) {
      await sendText(phone, t(lang, "kycBankMismatch"));
      return;
    }

    let updated = await markBankVerified(user.id, {
      bvn: context.kycBvn,
      firstName: context.kycFirstName,
      lastName: context.kycLastName,
      bankCode: context.kycBankCode,
      bankName: context.kycBankName ?? "",
      accountNumber: input,
    });

    await resetSession(sessionId);
    await sendText(
      phone,
      t(lang, "kycComplete", {
        name: updated.kycMaskedName ?? "",
        bank: updated.kycBankName ?? "",
        limit: formatNaira(getWalletLimitKobo(updated.kycStatus)),
        status: kycStatusLabel(updated.kycStatus),
      })
    );

    if (isBusinessAccount(updated) && !updated.dvaAccountNumber) {
      const { notifyBusinessProvisionResult } = await import("./onboarding.js");
      const result = await provisionBusinessAccount(phone, updated, context.kycBvn);
      updated = await notifyBusinessProvisionResult(phone, updated, result);
    }

    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, updated);
  } catch (err) {
    console.error("KYC bank verify failed:", err);
    await sendText(phone, t(lang, "kycBankFailed"));
  }
}
