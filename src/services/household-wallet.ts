import { prisma } from "../db/client.js";
import { updateUserWallet } from "../db/session.js";

export function isHouseholdBillProduct(
  productType: string | undefined
): boolean {
  return (
    productType === "electricity" ||
    productType === "airtime" ||
    productType === "data" ||
    productType === "education"
  );
}

export function householdIdFromMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const rec = metadata as { paidFrom?: unknown; householdId?: unknown };
  if (rec.paidFrom !== "household") return null;
  return typeof rec.householdId === "string" ? rec.householdId : null;
}

export async function deductHouseholdWallet(
  householdId: string,
  amountKobo: number
): Promise<boolean> {
  const result = await prisma.household.updateMany({
    where: { id: householdId, walletBalanceKobo: { gte: amountKobo } },
    data: { walletBalanceKobo: { decrement: amountKobo } },
  });
  return result.count > 0;
}

/** Refund a failed vend to the house pot if it was paid from there, else personal wallet. */
export async function refundPurchase(
  userId: string,
  amountKobo: number,
  metadata: unknown
): Promise<"household" | "personal"> {
  const householdId = householdIdFromMetadata(metadata);
  if (householdId) {
    await prisma.household.update({
      where: { id: householdId },
      data: { walletBalanceKobo: { increment: amountKobo } },
    });
    return "household";
  }
  await updateUserWallet(userId, amountKobo);
  return "personal";
}
