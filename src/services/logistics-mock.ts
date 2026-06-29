import {
  MOCK_LOGISTICS_PARTNER,
  estimateEtaLabel,
  getParcelSizeById,
  zoneSurchargeKobo,
  type ParcelSizeId,
} from "../constants/logistics.js";
import { formatNaira, generateReference } from "../utils/helpers.js";
import { sendText } from "./whatsapp.js";
import { prisma } from "../db/client.js";
import { TransactionStatus, TransactionType } from "@prisma/client";
import { getUserLanguage, t } from "../i18n/index.js";

export interface ShipmentQuote {
  feeKobo: number;
  partner: string;
  eta: string;
  sizeLabel: string;
  pickup: string;
  dropoff: string;
}

export interface ShipmentBooking {
  trackingRef: string;
  partnerCourier: string;
  quote: ShipmentQuote;
}

export function quoteMockShipment(
  sizeId: ParcelSizeId,
  pickup: string,
  dropoff: string
): ShipmentQuote | null {
  const size = getParcelSizeById(sizeId);
  if (!size) return null;

  const surcharge = zoneSurchargeKobo(pickup, dropoff);
  return {
    feeKobo: size.baseFeeKobo + surcharge,
    partner: MOCK_LOGISTICS_PARTNER,
    eta: estimateEtaLabel(pickup, dropoff),
    sizeLabel: size.label,
    pickup: pickup.trim(),
    dropoff: dropoff.trim(),
  };
}

export async function bookMockShipment(
  userId: string,
  phone: string,
  reference: string,
  quote: ShipmentQuote
): Promise<ShipmentBooking> {
  const trackingRef = generateReference("SHIP");
  const partnerCourier = "GIGL (mock)";

  await prisma.transaction.update({
    where: { reference },
    data: {
      status: TransactionStatus.PROCESSING,
      metadata: {
        productType: "ship_parcel",
        pickup: quote.pickup,
        dropoff: quote.dropoff,
        sizeLabel: quote.sizeLabel,
        partner: quote.partner,
        partnerCourier,
        trackingRef,
        eta: quote.eta,
      },
    },
  });

  const lang = getUserLanguage(
    await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { language: true } })
  );

  await sendText(
    phone,
    t(lang, "shipBookingConfirmed", {
      trackingRef,
      partner: partnerCourier,
      eta: quote.eta,
      pickup: quote.pickup,
      dropoff: quote.dropoff,
      amount: formatNaira(quote.feeKobo),
    })
  );

  await simulateTrackingUpdates(phone, lang, trackingRef);

  await prisma.transaction.update({
    where: { reference },
    data: { status: TransactionStatus.COMPLETED },
  });

  return { trackingRef, partnerCourier, quote };
}

async function simulateTrackingUpdates(
  phone: string,
  lang: ReturnType<typeof getUserLanguage>,
  trackingRef: string
) {
  const delays = [800, 1600, 2400];
  const keys = ["shipStatusPickedUp", "shipStatusInTransit", "shipStatusDelivered"] as const;

  for (let i = 0; i < keys.length; i++) {
    await sleep(delays[i]!);
    await sendText(phone, t(lang, keys[i]!, { trackingRef }));
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function processShipParcelPayment(
  reference: string,
  phone: string
): Promise<void> {
  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || tx.type !== TransactionType.SHIP_PARCEL) return;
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
  await deliverShipParcel(tx.userId, phone, reference);
}

export async function deliverShipParcel(
  userId: string,
  phone: string,
  reference: string
): Promise<void> {
  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || tx.userId !== userId) return;

  const meta = tx.metadata as Record<string, string | number | undefined>;
  const quote: ShipmentQuote = {
    feeKobo: tx.amountKobo,
    partner: String(meta.partner ?? MOCK_LOGISTICS_PARTNER),
    eta: String(meta.eta ?? "1–2 days"),
    sizeLabel: String(meta.sizeLabel ?? "Medium box"),
    pickup: String(meta.pickup ?? ""),
    dropoff: String(meta.dropoff ?? ""),
  };

  await bookMockShipment(userId, phone, reference, quote);
}
