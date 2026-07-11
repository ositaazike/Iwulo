import { ConversationState, KycStatus, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import {
  buyRateLabel,
  getBuyableTelco,
  isAirtimeBuyEnabled,
  listBuyableTelcos,
  payoutKoboForFaceValue,
  shareToCollectionHint,
} from "../constants/airtime-buy.js";
import { normalizeNgPhone } from "../constants/telcos.js";
import { resetSession, updateSession } from "../db/session.js";
import {
  canSellAirtime,
  createAirtimeSellOrder,
  markAirtimeSellSubmitted,
  rejectAirtimeSell,
  validateSellAmount,
} from "../services/airtime-buy.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira, parseAmountToKobo } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { withNavigationHint } from "./navigation.js";
import { sendPayoutDestinationList } from "./payout-ui.js";
import {
  airtimePayoutMethodFromDestination,
  parsePayoutDestination,
} from "../constants/payout-destination.js";
import {
  MENU_ACTIONS,
  SELL_TELCO_PREFIX,
  AMOUNT_BUTTON_PREFIX,
} from "./states.js";
import { stepHeader } from "./progress-ui.js";

async function goMainMenu(phone: string, user: User) {
  const { sendMainMenuToUser } = await import("./router.js");
  await sendMainMenuToUser(phone, user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function langOf(user: User): Language {
  return getUserLanguage(user);
}

export async function startSellAirtimeFlow(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);

  if (!isAirtimeBuyEnabled()) {
    await sendText(phone, t(lang, "airtimeSellDisabled"));
    await goMainMenu(phone, user);
    return;
  }

  if (!canSellAirtime(user)) {
    await sendText(phone, t(lang, "airtimeSellKycRequired"));
    await sendButtons(phone, t(lang, "navigationPrompt"), [
      { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return;
  }

  const telcos = listBuyableTelcos();
  if (telcos.length === 0) {
    await sendText(phone, t(lang, "airtimeSellDisabled"));
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.SELECT_SELL_TELCO,
    context: { productType: "airtime_sell" },
  });

  if (telcos.length === 1) {
    const telco = telcos[0]!;
    await updateSession(sessionId, {
      state: ConversationState.ENTER_SELL_AMOUNT,
      context: {
        productType: "airtime_sell",
        telcoId: telco.id,
        telcoName: telco.name,
        sellerPhone: phone,
      },
    });
    await sendSellAmountPrompt(phone, user, telco.rateBps);
    return;
  }

  await sendList(phone, t(lang, "selectSellTelco"), t(lang, "chooseNetwork"), [
    {
      title: t(lang, "chooseNetwork"),
      rows: telcos.map((telco) => ({
        id: `${SELL_TELCO_PREFIX}${telco.id}`,
        title: telco.name,
        description: `${buyRateLabel(telco.rateBps)} of face value`,
      })),
    },
  ]);
}

async function sendSellAmountPrompt(phone: string, user: User, rateBps: number) {
  const lang = langOf(user);
  await sendText(
    phone,
    t(lang, "enterSellAirtimeAmount", { rate: buyRateLabel(rateBps) })
  );
  await sendButtons(phone, t(lang, "orChoose"), [
    { id: `${AMOUNT_BUTTON_PREFIX}500`, title: "₦500" },
    { id: `${AMOUNT_BUTTON_PREFIX}1000`, title: "₦1,000" },
    { id: `${AMOUNT_BUTTON_PREFIX}2000`, title: "₦2,000" },
  ]);
}

export async function handleSelectSellTelco(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  if (!input.startsWith(SELL_TELCO_PREFIX)) {
    await sendText(phone, withNavigationHint(lang, t(lang, "selectSellTelcoHint")));
    await startSellAirtimeFlow(phone, user, sessionId);
    return;
  }

  const telcoId = input.slice(SELL_TELCO_PREFIX.length);
  const telco = getBuyableTelco(telcoId);
  if (!telco) {
    await sendText(phone, t(lang, "invalidTelco"));
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.ENTER_SELL_AMOUNT,
    context: {
      ...context,
      telcoId: telco.id,
      telcoName: telco.name,
      sellerPhone: phone,
    },
  });
  await sendSellAmountPrompt(phone, user, telco.rateBps);
}

export async function handleEnterSellAmount(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  let faceValueKobo: number | null = null;
  if (input.startsWith(AMOUNT_BUTTON_PREFIX)) {
    const val = input.slice(AMOUNT_BUTTON_PREFIX.length);
    if (val !== "custom") {
      faceValueKobo = parseAmountToKobo(val);
    }
  } else {
    faceValueKobo = parseAmountToKobo(input);
  }

  if (!faceValueKobo) {
    await sendText(phone, t(lang, "customAmount") + " (face value, min ₦100):");
    return;
  }

  const validation = await validateSellAmount(user.id, faceValueKobo, context.telcoId!);
  if (validation?.startsWith("minimum")) {
    await sendText(phone, t(lang, "airtimeSellMinAmount"));
    return;
  }
  if (validation?.startsWith("maximum")) {
    await sendText(phone, t(lang, "airtimeSellMaxAmount"));
    return;
  }
  if (validation?.startsWith("daily")) {
    await sendText(phone, t(lang, "airtimeSellDailyLimit"));
    return;
  }
  if (validation === "pending") {
    await sendText(phone, t(lang, "airtimeSellPendingOrder"));
    return;
  }
  if (validation === "disabled") {
    await sendText(phone, t(lang, "airtimeSellDisabled"));
    return;
  }

  const telco = getBuyableTelco(context.telcoId!);
  if (!telco) {
    await sendText(phone, t(lang, "airtimeSellDisabled"));
    return;
  }

  const payoutKobo = payoutKoboForFaceValue(faceValueKobo, telco.rateBps);

  await updateSession(sessionId, {
    state: ConversationState.SELECT_SELL_PAYOUT,
    context: {
      ...context,
      faceValueKobo,
      amountKobo: payoutKobo,
    },
  });

  const quoteIntro =
    stepHeader(lang, "sellAirtime", 3, 3) +
    "\n\n" +
    t(lang, "airtimeSellQuote", {
      telco: context.telcoName ?? telco.name,
      face: formatNaira(faceValueKobo),
      payout: formatNaira(payoutKobo),
      rate: buyRateLabel(telco.rateBps),
    });

  await sendPayoutDestinationList(phone, lang, {
    intro: quoteIntro,
    includeSpendBalance: true,
  });
}

export async function handleSelectSellPayout(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  let payoutMethod: "wallet" | "bank" | null = null;
  const destination = parsePayoutDestination(input);
  if (destination) {
    payoutMethod = airtimePayoutMethodFromDestination(destination);
  }

  if (!payoutMethod) {
    await sendText(phone, t(lang, "airtimeSellChoosePayout"));
    return;
  }

  if (payoutMethod === "bank" && user.kycStatus !== KycStatus.BANK_VERIFIED) {
    await sendText(phone, t(lang, "airtimeSellKycRequired"));
    return;
  }

  const telco = getBuyableTelco(context.telcoId!);
  if (!telco || !context.faceValueKobo) {
    await sendText(phone, t(lang, "transactionError"));
    return;
  }

  const sellerPhone = normalizeNgPhone(context.sellerPhone ?? phone) ?? phone;
  const { reference, metadata } = await createAirtimeSellOrder({
    userId: user.id,
    telcoId: telco.id,
    sellerPhone,
    faceValueKobo: context.faceValueKobo,
    payoutMethod,
  });

  const faceNaira = context.faceValueKobo / 100;
  const hint = shareToCollectionHint(telco.id, telco.collectionPhone, faceNaira);
  const collectionDisplay = telco.collectionPhone.startsWith("234")
    ? `0${telco.collectionPhone.slice(3)}`
    : telco.collectionPhone;

  await updateSession(sessionId, {
    state: ConversationState.AWAITING_AIRTIME_TRANSFER,
    context: {
      ...context,
      pendingTransactionRef: reference,
      payoutMethod,
    },
  });

  await sendText(
    phone,
    t(lang, "airtimeSellInstructions", {
      telco: metadata.telcoName,
      face: formatNaira(context.faceValueKobo),
      collection: collectionDisplay,
      hint,
      payout: formatNaira(metadata.payoutKobo),
      ref: reference,
    })
  );

  await sendButtons(phone, t(lang, "airtimeSellConfirmSent"), [
    { id: MENU_ACTIONS.AIRTIME_SENT, title: t(lang, "airtimeSent") },
    { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
  ]);
}

export async function handleAwaitingAirtimeTransfer(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    const ref = context.pendingTransactionRef;
    if (ref) await rejectAirtimeSell(ref);
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  if (input !== MENU_ACTIONS.AIRTIME_SENT) {
    await sendText(phone, t(lang, "airtimeSellTapSent"));
    return;
  }

  const ref = context.pendingTransactionRef;
  if (!ref) {
    await sendText(phone, t(lang, "transactionError"));
    return;
  }

  await markAirtimeSellSubmitted(ref);
  await resetSession(sessionId);
  await goMainMenu(phone, user);
}
