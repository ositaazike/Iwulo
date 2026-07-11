import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { resetSession, updateSession } from "../db/session.js";
import {
  COLLECTION_MIN_KOBO,
  createCollectionInvoice,
  cancelCollectionInvoice,
} from "../services/collection.js";
import { canFundWallet } from "../services/kyc.js";
import { sendButtons, sendImage, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import {
  formatNaira,
  parseAmountToKobo,
} from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { AMOUNT_BUTTON_PREFIX, MENU_ACTIONS } from "./states.js";

const COLLECT_PRESETS_KOBO = [50_000, 100_000, 500_000] as const;

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function parseCollectAmount(input: string): number | null {
  if (input.startsWith(AMOUNT_BUTTON_PREFIX)) {
    const val = input.slice(AMOUNT_BUTTON_PREFIX.length);
    if (val === "custom") return null;
    const kobo = parseInt(val, 10);
    return Number.isFinite(kobo) && kobo > 0 ? kobo : null;
  }
  const kobo = parseAmountToKobo(input);
  return kobo !== null && kobo > 0 ? kobo : null;
}

async function sendCollectAmountPrompt(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(phone, t(lang, "collectEnterAmount"), t(lang, "chooseAmount"), [
    {
      title: t(lang, "chooseAmount"),
      rows: [
        { id: `${AMOUNT_BUTTON_PREFIX}50000`, title: "₦500", description: t(lang, "menuDescCollect") },
        { id: `${AMOUNT_BUTTON_PREFIX}100000`, title: "₦1,000", description: t(lang, "menuDescCollect") },
        { id: `${AMOUNT_BUTTON_PREFIX}500000`, title: "₦5,000", description: t(lang, "menuDescCollect") },
        { id: `${AMOUNT_BUTTON_PREFIX}custom`, title: t(lang, "customAmount"), description: t(lang, "collectCustomAmountHint") },
      ],
    },
  ]);
}

export async function startCollectFlow(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);

  if (!canFundWallet(user)) {
    await sendText(phone, t(lang, "collectKycRequired"));
    await sendButtons(phone, t(lang, "navigationPrompt"), [
      { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.COLLECT_ENTER_AMOUNT,
    context: {},
  });
  await sendCollectAmountPrompt(phone, user);
}

async function deliverInvoice(
  phone: string,
  user: User,
  sessionId: string,
  amountKobo: number,
  note?: string
) {
  const lang = langOf(user);

  try {
    const invoice = await createCollectionInvoice(user, amountKobo, note);

    const caption = t(lang, "collectQrCaption", {
      amount: formatNaira(invoice.amountKobo),
      ref: invoice.reference,
    });

    try {
      await sendImage(phone, invoice.qrImageUrl, caption);
    } catch (imgErr) {
      console.error("QR image send failed:", imgErr);
      await sendText(phone, `${caption}\n\n${t(lang, "collectImageFallback")}`);
    }

    if (invoice.checkoutUrl) {
      await sendText(phone, t(lang, "collectCheckoutFallback", { url: invoice.checkoutUrl }));
    }

    await sendButtons(phone, t(lang, "collectShareHint"), [
      { id: MENU_ACTIONS.COLLECT_NEW, title: t(lang, "collectNewAmount") },
      { id: MENU_ACTIONS.CANCEL, title: t(lang, "collectCancelInvoice") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);

    await updateSession(sessionId, {
      state: ConversationState.IDLE,
      context: { pendingCollectionRef: invoice.reference },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "COLLECTION_MIN_AMOUNT") {
      await sendText(
        phone,
        t(lang, "collectMinAmount", { min: formatNaira(COLLECTION_MIN_KOBO) })
      );
      await sendCollectAmountPrompt(phone, user);
      return;
    }
    console.error("Collection invoice failed:", err);
    await sendText(phone, t(lang, "errorGeneric"));
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
  }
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
    if (context.pendingCollectionRef) {
      await cancelCollectionInvoice(user.id, context.pendingCollectionRef);
    }
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.COLLECT_NEW) {
    await startCollectFlow(phone, user, sessionId);
    return;
  }

  if (input === `${AMOUNT_BUTTON_PREFIX}custom`) {
    await sendText(phone, t(lang, "collectCustomAmountHint"));
    return;
  }

  const amountKobo = parseCollectAmount(input);
  if (amountKobo === null) {
    await sendText(phone, t(lang, "collectInvalidAmount"));
    await sendCollectAmountPrompt(phone, user);
    return;
  }

  await deliverInvoice(phone, user, sessionId, amountKobo, context.collectionNote);
}

export async function createCollectInvoiceFromAmount(
  phone: string,
  user: User,
  sessionId: string,
  amountKobo: number,
  note?: string
) {
  await deliverInvoice(phone, user, sessionId, amountKobo, note);
}

export { COLLECT_PRESETS_KOBO };
