import { ConversationState, TransactionStatus, TransactionType, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { PARCEL_SIZES, getParcelSizeById, type ParcelSizeId } from "../constants/logistics.js";
import { prisma } from "../db/client.js";
import { deductWallet, resetSession, updateSession } from "../db/session.js";
import { isLogisticsEnabled } from "../config/env.js";
import { quoteMockShipment, deliverShipParcel } from "../services/logistics-mock.js";
import { sendButtons, sendList, sendLocation, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira, generateReference } from "../utils/helpers.js";
import { resolveShipLocationInput, type ShipLocationResult } from "../utils/location.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { stepHeader } from "./progress-ui.js";
import { MENU_ACTIONS, SHIP_SIZE_PREFIX } from "./states.js";

const SHIP_STEPS = 4;

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function parseSizeId(input: string): ParcelSizeId | null {
  if (!input.startsWith(SHIP_SIZE_PREFIX)) return null;
  const id = input.slice(SHIP_SIZE_PREFIX.length);
  return getParcelSizeById(id) ? (id as ParcelSizeId) : null;
}

async function goMainMenu(phone: string, user: User) {
  const { sendMainMenuToUser } = await import("./router.js");
  await sendMainMenuToUser(phone, user);
}

async function sendSizePrompt(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(
    phone,
    stepHeader(lang, "shipParcel", 1, SHIP_STEPS) + "\n\n" + t(lang, "shipSelectSize"),
    t(lang, "shipChooseSize"),
    [
      {
        title: t(lang, "shipChooseSize"),
        rows: PARCEL_SIZES.map((s) => ({
          id: `${SHIP_SIZE_PREFIX}${s.id}`,
          title: s.label.slice(0, 24),
          description: s.description.slice(0, 72),
        })),
      },
    ]
  );
}

export async function startShipFlow(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);

  if (!isLogisticsEnabled()) {
    await sendText(phone, t(lang, "shipDisabled"));
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.SHIP_SELECT_SIZE,
    context: { productType: "ship_parcel" },
  });
  await sendSizePrompt(phone, user);
}

export async function handleShipSelectSize(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  const sizeId = parseSizeId(input);
  if (!sizeId) {
    await sendText(phone, t(lang, "shipInvalidSize"));
    await sendSizePrompt(phone, user);
    return;
  }

  const size = getParcelSizeById(sizeId)!;
  await updateSession(sessionId, {
    state: ConversationState.SHIP_ENTER_PICKUP,
    context: {
      ...context,
      shipSizeId: sizeId,
      shipSizeLabel: size.label,
    },
  });

  await sendText(
    phone,
    stepHeader(lang, "shipParcel", 2, SHIP_STEPS) + "\n\n" + t(lang, "shipEnterPickup")
  );
}

async function confirmShipLocation(
  phone: string,
  lang: Language,
  resolved: ShipLocationResult
): Promise<void> {
  if (resolved.lat != null && resolved.lng != null) {
    await sendLocation(phone, {
      latitude: resolved.lat,
      longitude: resolved.lng,
      name: resolved.label.slice(0, 256),
      address: resolved.label.slice(0, 256),
    });
  }

  const messageKey = resolved.pinned ? "shipLocationPinned" : "shipLocationApprox";
  await sendText(
    phone,
    t(lang, messageKey, {
      location: resolved.label,
      mapsLink: resolved.mapsLink,
    })
  );
}

export async function handleShipEnterPickup(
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
    await goMainMenu(phone, user);
    return;
  }

  const resolved = await resolveShipLocationInput(msg, input);
  if (!resolved) {
    await sendText(phone, t(lang, "shipInvalidAddress"));
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.SHIP_ENTER_DROPOFF,
    context: {
      ...context,
      shipPickup: resolved.label,
      shipPickupLat: resolved.lat,
      shipPickupLng: resolved.lng,
    },
  });

  await confirmShipLocation(phone, lang, resolved);

  await sendText(
    phone,
    stepHeader(lang, "shipParcel", 3, SHIP_STEPS) + "\n\n" + t(lang, "shipEnterDropoff")
  );
}

export async function handleShipEnterDropoff(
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
    await goMainMenu(phone, user);
    return;
  }

  const resolved = await resolveShipLocationInput(msg, input);
  if (!resolved) {
    await sendText(phone, t(lang, "shipInvalidAddress"));
    return;
  }

  const sizeId = context.shipSizeId as ParcelSizeId | undefined;
  const pickup = context.shipPickup ?? "";
  if (!sizeId || !pickup) {
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  await confirmShipLocation(phone, lang, resolved);

  const quote = quoteMockShipment(sizeId, pickup, resolved.label);
  if (!quote) {
    await sendText(phone, t(lang, "shipQuoteFailed"));
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.SHIP_REVIEW_QUOTE,
    context: {
      ...context,
      shipDropoff: resolved.label,
      shipDropoffLat: resolved.lat,
      shipDropoffLng: resolved.lng,
      amountKobo: quote.feeKobo,
      shipPartner: quote.partner,
      shipEta: quote.eta,
    },
  });

  await showShipQuote(phone, user, quote);
}

async function showShipQuote(phone: string, user: User, quote: ReturnType<typeof quoteMockShipment>) {
  if (!quote) return;
  const lang = langOf(user);
  const canPayFromWallet = user.walletBalanceKobo >= quote.feeKobo;

  let text = t(lang, "shipQuoteSummary", {
    pickup: quote.pickup,
    dropoff: quote.dropoff,
    size: quote.sizeLabel,
    amount: formatNaira(quote.feeKobo),
    partner: quote.partner,
    eta: quote.eta,
    balance: formatNaira(user.walletBalanceKobo),
  });

  text += canPayFromWallet ? t(lang, "canPayFromWallet") : t(lang, "insufficientWallet");

  const buttons = canPayFromWallet
    ? [
        { id: MENU_ACTIONS.PAY_WALLET, title: t(lang, "payFromWallet") },
        { id: MENU_ACTIONS.PAY_LINK, title: t(lang, "payWithLink") },
        { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
      ]
    : [
        { id: MENU_ACTIONS.PAY_LINK, title: t(lang, "payWithLink") },
        { id: MENU_ACTIONS.FUND_WALLET, title: t(lang, "fundWalletFirst") },
        { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
      ];

  await sendButtons(phone, text, buttons);
}

export async function handleShipReviewQuote(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.FUND_WALLET) {
    const { handleFundWalletFlow } = await import("./router.js");
    await handleFundWalletFlow(phone, user, sessionId);
    return;
  }

  const sizeId = context.shipSizeId as ParcelSizeId | undefined;
  const pickup = context.shipPickup ?? "";
  const dropoff = context.shipDropoff ?? "";
  const quote = sizeId ? quoteMockShipment(sizeId, pickup, dropoff) : null;

  if (!quote || !context.amountKobo) {
    await sendText(phone, t(lang, "shipQuoteFailed"));
    await goMainMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.PAY_WALLET) {
    if (user.walletBalanceKobo < context.amountKobo) {
      await sendText(phone, t(lang, "insufficientBalance"));
      await showShipQuote(phone, user, quote);
      return;
    }

    const reference = generateReference("IW");
    await prisma.transaction.create({
      data: {
        userId: user.id,
        reference,
        type: TransactionType.SHIP_PARCEL,
        status: TransactionStatus.PROCESSING,
        amountKobo: context.amountKobo,
        metadata: {
          productType: "ship_parcel",
          pickup,
          dropoff,
          pickupLat: context.shipPickupLat,
          pickupLng: context.shipPickupLng,
          dropoffLat: context.shipDropoffLat,
          dropoffLng: context.shipDropoffLng,
          sizeLabel: quote.sizeLabel,
          partner: quote.partner,
          eta: quote.eta,
        },
      },
    });

    const deducted = await deductWallet(user.id, context.amountKobo);
    if (!deducted) {
      await prisma.transaction.update({
        where: { reference },
        data: { status: TransactionStatus.FAILED },
      });
      await sendText(phone, t(lang, "paymentFailed"));
      return;
    }

    await updateSession(sessionId, {
      state: ConversationState.PROCESSING,
      context: { ...context, pendingTransactionRef: reference },
    });

    await sendText(phone, t(lang, "shipProcessing"));
    await deliverShipParcel(user.id, phone, reference);
    await resetSession(sessionId);
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    await goMainMenu(phone, updated);
    return;
  }

  if (input === MENU_ACTIONS.PAY_LINK) {
    const { initiatePaymentLinkForContext } = await import("./router.js");
    await initiatePaymentLinkForContext(phone, user, sessionId, context);
    return;
  }

  await sendText(phone, t(lang, "choosePayment"));
  await showShipQuote(phone, user, quote);
}
