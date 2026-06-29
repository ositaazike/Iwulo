import { TransactionType } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { deliverElectricity } from "./electricity.js";
import { deliverTelecom } from "./telecom.js";

export function transactionTypeFromContext(context: SessionContext): TransactionType {
  if (context.productType === "airtime") return TransactionType.AIRTIME;
  if (context.productType === "data") return TransactionType.DATA;
  if (context.productType === "education") return TransactionType.EDUCATION;
  if (context.productType === "gift_card") return TransactionType.GIFT_CARD;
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
    quantity: context.quantity,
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
  }
}

export function paystackMetadataType(context: SessionContext): string {
  return context.productType ?? "electricity";
}
