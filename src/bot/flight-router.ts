import { ConversationState, TransactionStatus, TransactionType, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { DOMESTIC_ROUTES, getRouteById } from "../constants/flights.js";
import { prisma } from "../db/client.js";
import { deductWallet, resetSession, updateSession } from "../db/session.js";
import { isFlightsEnabled } from "../config/env.js";
import {
  deliverFlight,
  parseOfferFromContext,
  serializeOffer,
} from "../services/flight-booking.js";
import { searchFlights, type FlightOffer } from "../services/flight-providers/index.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira, generateReference } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { stepHeader } from "./progress-ui.js";
import { FLIGHT_OFFER_PREFIX, FLIGHT_ROUTE_PREFIX, MENU_ACTIONS } from "./states.js";

const FLIGHT_STEPS = 5;

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function parseRouteId(input: string): string | null {
  if (!input.startsWith(FLIGHT_ROUTE_PREFIX)) return null;
  const id = input.slice(FLIGHT_ROUTE_PREFIX.length);
  return getRouteById(id) ? id : null;
}

function parseOfferId(input: string): string | null {
  if (!input.startsWith(FLIGHT_OFFER_PREFIX)) return null;
  return input.slice(FLIGHT_OFFER_PREFIX.length);
}

function parseDateInput(input: string): string | null {
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const d = new Date(`${trimmed}T12:00:00`);
    if (!Number.isNaN(d.getTime()) && d >= startOfToday()) return trimmed;
    return null;
  }
  if (trimmed === "tomorrow") {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  }
  if (trimmed === "next_week") {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

async function goMainMenu(phone: string, user: User) {
  const { sendMainMenuToUser } = await import("./router.js");
  await sendMainMenuToUser(phone, user);
}

async function sendRoutePrompt(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(
    phone,
    stepHeader(lang, "bookFlight", 1, FLIGHT_STEPS) + "\n\n" + t(lang, "flightSelectRoute"),
    t(lang, "flightChooseRoute"),
    [
      {
        title: t(lang, "flightChooseRoute"),
        rows: DOMESTIC_ROUTES.map((r) => ({
          id: `${FLIGHT_ROUTE_PREFIX}${r.id}`,
          title: r.label.slice(0, 24),
          description: `${r.duration} · domestic`.slice(0, 72),
        })),
      },
    ]
  );
}

export async function startFlightFlow(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);

  if (!isFlightsEnabled()) {
    await sendText(phone, t(lang, "flightDisabled"));
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.FLIGHT_SELECT_ROUTE,
    context: { productType: "flight" },
  });
  await sendRoutePrompt(phone, user);
}

export async function handleFlightSelectRoute(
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

  const routeId = parseRouteId(input);
  const route = routeId ? getRouteById(routeId) : undefined;
  if (!route) {
    await sendText(phone, t(lang, "flightInvalidRoute"));
    await sendRoutePrompt(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.FLIGHT_ENTER_DATE,
    context: {
      ...context,
      flightRouteId: route.id,
      flightOrigin: route.origin,
      flightDestination: route.destination,
      flightRouteLabel: route.label,
    },
  });

  await sendButtons(
    phone,
    stepHeader(lang, "bookFlight", 2, FLIGHT_STEPS) +
      "\n\n" +
      t(lang, "flightEnterDate", { route: route.label }),
    [
      { id: "tomorrow", title: t(lang, "flightDateTomorrow") },
      { id: "next_week", title: t(lang, "flightDateNextWeek") },
      { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
    ]
  );
  await sendText(phone, t(lang, "flightDateHint"));
}

export async function handleFlightEnterDate(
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

  const date = parseDateInput(input) ?? parseDateInput(input.toLowerCase());
  if (!date) {
    await sendText(phone, t(lang, "flightInvalidDate"));
    return;
  }

  const origin = context.flightOrigin;
  const destination = context.flightDestination;
  if (!origin || !destination) {
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  await sendText(phone, t(lang, "flightSearching"));

  let offers: FlightOffer[];
  try {
    offers = await searchFlights({
      origin,
      destination,
      departureDate: date,
      passengers: 1,
    });
  } catch (err) {
    console.error("Flight search failed:", err);
    await sendText(phone, t(lang, "flightSearchFailed"));
    await goMainMenu(phone, user);
    return;
  }

  if (offers.length === 0) {
    await sendText(phone, t(lang, "flightNoOffers"));
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.FLIGHT_SELECT_OFFER,
    context: {
      ...context,
      flightDepartureDate: date,
      flightOffers: offers.map(serializeOffer),
    },
  });

  await sendList(
    phone,
    stepHeader(lang, "bookFlight", 3, FLIGHT_STEPS) + "\n\n" + t(lang, "flightSelectOffer"),
    t(lang, "flightChooseOffer"),
    [
      {
        title: t(lang, "flightChooseOffer"),
        rows: offers.slice(0, 10).map((o) => ({
          id: `${FLIGHT_OFFER_PREFIX}${encodeURIComponent(o.id)}`,
          title: `${o.airline} ${o.flightNumber}`.slice(0, 24),
          description: `${o.departureTime} · ${formatNaira(o.priceKobo)}`.slice(0, 72),
        })),
      },
    ]
  );
}

export async function handleFlightSelectOffer(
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

  const offerId = parseOfferId(input);
  if (!offerId) {
    await sendText(phone, t(lang, "flightInvalidOffer"));
    return;
  }

  const offers = (context.flightOffers as FlightOffer[] | undefined) ?? [];
  const offer = offers.find((o) => o.id === decodeURIComponent(offerId));
  if (!offer) {
    await sendText(phone, t(lang, "flightInvalidOffer"));
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.FLIGHT_ENTER_PASSENGER,
    context: {
      ...context,
      flightOffer: serializeOffer(offer),
      amountKobo: offer.priceKobo,
    },
  });

  await sendText(
    phone,
    stepHeader(lang, "bookFlight", 4, FLIGHT_STEPS) +
      "\n\n" +
      t(lang, "flightEnterPassenger", {
        airline: offer.airline,
        flight: offer.flightNumber,
        amount: formatNaira(offer.priceKobo),
      })
  );
}

export async function handleFlightEnterPassenger(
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

  if (input.length < 3 || !input.includes(" ")) {
    await sendText(phone, t(lang, "flightInvalidPassenger"));
    return;
  }

  const offer = parseOfferFromContext(context.flightOffer);
  if (!offer) {
    await sendText(phone, t(lang, "flightSearchFailed"));
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.FLIGHT_REVIEW_QUOTE,
    context: {
      ...context,
      passengerName: input,
      amountKobo: offer.priceKobo,
    },
  });

  await showFlightQuote(phone, user, offer, input, context.flightRouteLabel ?? "");
}

async function showFlightQuote(
  phone: string,
  user: User,
  offer: FlightOffer,
  passengerName: string,
  routeLabel: string
) {
  const lang = langOf(user);
  const canPayFromWallet = user.walletBalanceKobo >= offer.priceKobo;

  let text = t(lang, "flightQuoteSummary", {
    route: routeLabel || `${offer.origin} → ${offer.destination}`,
    date: offer.departureDate,
    time: `${offer.departureTime} – ${offer.arrivalTime}`,
    airline: offer.airline,
    flight: offer.flightNumber,
    passenger: passengerName,
    amount: formatNaira(offer.priceKobo),
    balance: formatNaira(user.walletBalanceKobo),
    provider: offer.provider,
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

export async function handleFlightReviewQuote(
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

  const offer = parseOfferFromContext(context.flightOffer);
  const passengerName = context.passengerName ?? "";
  if (!offer || !context.amountKobo) {
    await sendText(phone, t(lang, "flightSearchFailed"));
    await goMainMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.PAY_WALLET) {
    if (user.walletBalanceKobo < context.amountKobo) {
      await sendText(phone, t(lang, "insufficientBalance"));
      await showFlightQuote(phone, user, offer, passengerName, context.flightRouteLabel ?? "");
      return;
    }

    const reference = generateReference("IW");
    await prisma.transaction.create({
      data: {
        userId: user.id,
        reference,
        type: TransactionType.FLIGHT,
        status: TransactionStatus.PROCESSING,
        amountKobo: context.amountKobo,
        metadata: {
          productType: "flight",
          passengerName,
          flightOffer: serializeOffer(offer),
          flightRouteLabel: context.flightRouteLabel,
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

    await deliverFlight(user.id, phone, reference);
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
  await showFlightQuote(phone, user, offer, passengerName, context.flightRouteLabel ?? "");
}
