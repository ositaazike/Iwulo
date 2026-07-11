import { TransactionType } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { deliverElectricity } from "./electricity.js";
import { deliverTelecom } from "./telecom.js";

export function transactionTypeFromContext(context: SessionContext): TransactionType {
  if (context.productType === "airtime") return TransactionType.AIRTIME;
  if (context.productType === "data") return TransactionType.DATA;
  if (context.productType === "education") return TransactionType.EDUCATION;
  if (context.productType === "gift_card") return TransactionType.GIFT_CARD;
  if (context.productType === "ship_parcel") return TransactionType.SHIP_PARCEL;
  if (context.productType === "flight") return TransactionType.FLIGHT;
  if (context.productType === "supermarket") return TransactionType.SUPERMARKET;
  return TransactionType.ELECTRICITY;
}

export function buildOrderMetadata(context: SessionContext): Record<string, string | number | undefined> {
  const base = {
    productType: context.productType ?? "electricity",
    serviceId: context.serviceId,
    telcoName: context.telcoName,
    recipientPhone: context.recipientPhone,
    variationCode: context.variationCode,
    planName: context.planName,
    discoName: context.discoName,
    meterNumber: context.meterNumber,
    meterType: context.meterType,
    customerName: context.customerName,
    educationExamId: context.educationExamId,
    educationExamName: context.educationExamName,
    jambProfileId: context.jambProfileId,
    giftCardBrandId: context.giftCardBrandId,
    giftCardBrandName: context.giftCardBrandName,
    shipPickup: context.shipPickup,
    shipDropoff: context.shipDropoff,
    shipPickupLat: context.shipPickupLat,
    shipPickupLng: context.shipPickupLng,
    shipDropoffLat: context.shipDropoffLat,
    shipDropoffLng: context.shipDropoffLng,
    shipSizeLabel: context.shipSizeLabel,
    shipPartner: context.shipPartner,
    shipEta: context.shipEta,
    passengerName: context.passengerName,
    flightRouteLabel: context.flightRouteLabel,
    flightOrigin: context.flightOrigin,
    flightDestination: context.flightDestination,
    flightDepartureDate: context.flightDepartureDate,
    flightOffer: context.flightOffer,
    quantity: context.quantity,
    supermarketCartSummary: context.supermarketCartSummary,
  };
  return Object.fromEntries(
    Object.entries(base).filter(([, v]) => v !== undefined)
  ) as Record<string, string | number | undefined>;
}

export async function fulfillOrder(
  userId: string,
  phone: string,
  reference: string,
  type: TransactionType
): Promise<void> {
  if (type === TransactionType.ELECTRICITY) {
    await deliverElectricity(userId, phone, reference);
    return;
  }
  if (type === TransactionType.AIRTIME || type === TransactionType.DATA) {
    await deliverTelecom(userId, phone, reference);
    return;
  }
  if (type === TransactionType.EDUCATION) {
    const { deliverEducation } = await import("./education.js");
    await deliverEducation(userId, phone, reference);
    return;
  }
  if (type === TransactionType.GIFT_CARD) {
    const { deliverGiftCard } = await import("./giftcard.js");
    await deliverGiftCard(userId, phone, reference);
    return;
  }
  if (type === TransactionType.SHIP_PARCEL) {
    const { deliverShipParcel } = await import("./logistics-mock.js");
    await deliverShipParcel(userId, phone, reference);
    return;
  }
  if (type === TransactionType.FLIGHT) {
    const { deliverFlight } = await import("./flight-booking.js");
    await deliverFlight(userId, phone, reference);
  }
}

export function paystackMetadataType(context: SessionContext): string {
  return context.productType ?? "electricity";
}
