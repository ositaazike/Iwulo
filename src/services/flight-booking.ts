import { Prisma, TransactionStatus, TransactionType } from "@prisma/client";
import { formatNaira, generateReference } from "../utils/helpers.js";
import { prisma } from "../db/client.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { sendText } from "./whatsapp.js";
import { bookFlight, type FlightOffer } from "./flight-providers/index.js";

export async function processFlightPayment(reference: string, phone: string): Promise<void> {
  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || tx.type !== TransactionType.FLIGHT) return;
  if (
    tx.status === TransactionStatus.COMPLETED ||
    tx.status === TransactionStatus.PROCESSING
  ) {
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: tx.userId } });
  const lang = getUserLanguage(user ?? { language: "en" });

  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: TransactionStatus.PAID },
  });

  await sendText(phone, t(lang, "paymentReceived"));
  await deliverFlight(tx.userId, phone, reference);
}

export async function deliverFlight(
  userId: string,
  phone: string,
  reference: string
): Promise<void> {
  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || tx.userId !== userId) return;
  if (tx.status === TransactionStatus.COMPLETED) return;

  const meta = tx.metadata as Record<string, string | number | undefined>;
  const offer = meta.flightOffer as unknown as FlightOffer | undefined;
  const passengerName = String(meta.passengerName ?? "Passenger");

  if (!offer?.id) {
    await sendText(phone, t(getUserLanguage({ language: "en" }), "flightBookingFailed"));
    return;
  }

  await prisma.transaction.update({
    where: { reference },
    data: { status: TransactionStatus.PROCESSING },
  });

  const lang = getUserLanguage(
    await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { language: true } })
  );

  await sendText(phone, t(lang, "flightProcessing"));

  const booking = await bookFlight(offer, passengerName);

  await prisma.transaction.update({
    where: { reference },
    data: {
      status: TransactionStatus.COMPLETED,
      metadata: {
        ...meta,
        pnr: booking.pnr,
        ticketRef: booking.ticketRef,
      },
    },
  });

  await sendText(
    phone,
    t(lang, "flightTicketConfirmed", {
      pnr: booking.pnr,
      ticketRef: booking.ticketRef,
      passenger: passengerName,
      airline: offer.airline,
      flightNumber: offer.flightNumber,
      route: `${offer.origin} → ${offer.destination}`,
      date: offer.departureDate,
      time: `${offer.departureTime} – ${offer.arrivalTime}`,
      amount: formatNaira(offer.priceKobo),
    })
  );
}

export function serializeOffer(offer: FlightOffer): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(offer)) as Prisma.InputJsonValue;
}

export function parseOfferFromContext(raw: unknown): FlightOffer | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as FlightOffer;
  if (!o.id || !o.priceKobo) return null;
  return o;
}

export function generateTicketRef(): string {
  return generateReference("TKT");
}
