import { TransactionType } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { deliverElectricity } from "./electricity.js";
import { deliverTelecom } from "./telecom.js";

export function transactionTypeFromContext(context: SessionContext): TransactionType {
  if (context.productType === "airtime") return TransactionType.AIRTIME;
  if (context.productType === "data") return TransactionType.DATA;
  if (context.productType === "supermarket") return TransactionType.SUPERMARKET;
  return TransactionType.ELECTRICITY;
}

export function buildOrderMetadata(context: SessionContext): Record<string, string | undefined> {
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
    supermarketCartSummary: context.supermarketCartSummary,
  };
  return Object.fromEntries(
    Object.entries(base).filter(([, v]) => v !== undefined)
  ) as Record<string, string | undefined>;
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
  }
}

export function paystackMetadataType(context: SessionContext): string {
  return context.productType ?? "electricity";
}
