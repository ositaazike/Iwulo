import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { resetSession, updateSession } from "../db/session.js";
import { ensureMerchantPos, type MerchantPosProfile } from "../services/merchant-pos.js";
import { isBusinessAccount } from "../services/account-type.js";
import { canFundWallet } from "../services/kyc.js";
import { sendButtons, sendImage, sendText, type InboundMessage } from "../services/whatsapp.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { MENU_ACTIONS } from "./states.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function buildPosCaption(lang: Language, profile: MerchantPosProfile): string {
  let caption = `${t(lang, "collectPosTitle")}\n\n${t(lang, "collectPosCaption")}\n\n${t(lang, "collectPosPayLink", {
    url: profile.payUrl,
  })}`;

  if (profile.contactlessOnly) {
    caption += `\n\n${t(lang, "collectPosContactlessOnly")}`;
  } else if (profile.bankName && profile.accountNumber) {
    caption += `\n\n${t(lang, "collectPosAccount", {
      bank: profile.bankName,
      account: profile.accountNumber,
      name: profile.accountName,
    })}`;
  }

  return caption;
}

async function deliverPosCard(phone: string, user: User, sessionId: string, bvn?: string) {
  const lang = langOf(user);

  try {
    const profile = await ensureMerchantPos(phone, user, bvn);
    const caption = buildPosCaption(lang, profile);

    if (profile.contactlessOnly) {
      await sendText(phone, t(lang, "collectPosDvaUnavailable"));
    }

    try {
      await sendImage(phone, profile.cardUrl, caption);
    } catch (imgErr) {
      console.error("POS card image send failed:", imgErr);
      await sendText(phone, `${caption}\n\n${t(lang, "collectImageFallback")}`);
    }

    await sendButtons(phone, t(lang, "collectPrintHint"), [
      { id: MENU_ACTIONS.COLLECT_NEW, title: t(lang, "collectResendCard") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);

    await updateSession(sessionId, {
      state: ConversationState.IDLE,
      context: {},
    });
  } catch (err) {
    if (err instanceof Error && err.message === "MONNIFY_BVN_REQUIRED") {
      await updateSession(sessionId, {
        state: ConversationState.COLLECT_ENTER_AMOUNT,
        context: { awaitingMonnifyBvn: true },
      });
      await sendText(phone, t(lang, "kycEnterBvn"));
      return;
    }
    if (err instanceof Error && err.message === "KYC_REQUIRED") {
      await sendText(phone, t(lang, "collectKycRequired"));
      await sendButtons(phone, t(lang, "navigationPrompt"), [
        { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
        { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
      ]);
      return;
    }
    console.error("POS card delivery failed:", err);
    await sendText(phone, t(lang, "errorGeneric"));
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
  }
}

export async function startCollectFlow(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);

  if (!isBusinessAccount(user)) {
    const { promptOpenBusinessAccount } = await import("./onboarding.js");
    await promptOpenBusinessAccount(phone, user);
    return;
  }

  if (!canFundWallet(user)) {
    await sendText(phone, t(lang, "collectKycRequired"));
    await sendButtons(phone, t(lang, "navigationPrompt"), [
      { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return;
  }

  await deliverPosCard(phone, user, sessionId);
}

export async function handleCollectAmount(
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

  if (input === MENU_ACTIONS.COLLECT_NEW) {
    await deliverPosCard(phone, user, sessionId);
    return;
  }

  if (context.awaitingMonnifyBvn) {
    const bvn = input.replace(/\D/g, "");
    if (bvn.length !== 11) {
      await sendText(phone, t(lang, "kycEnterBvn"));
      return;
    }
    await deliverPosCard(phone, user, sessionId, bvn);
    return;
  }

  await deliverPosCard(phone, user, sessionId);
}

export async function createCollectInvoiceFromAmount(
  phone: string,
  user: User,
  sessionId: string,
  _amountKobo: number,
  _note?: string
) {
  await deliverPosCard(phone, user, sessionId);
}

/** Resend POS card from idle menu (Send again button). */
export async function resendPosCard(phone: string, user: User, sessionId: string) {
  await startCollectFlow(phone, user, sessionId);
}
