import type { User } from "@prisma/client";
import { getOrCreateUser, setUserDva } from "../db/session.js";
import {
  getPaymentProviderById,
  monnifyProvider,
  paystackProvider,
  type PaymentProviderId,
} from "./payments/index.js";

async function assignViaProvider(
  providerId: PaymentProviderId,
  phone: string,
  user: User,
  bvn?: string
): Promise<User> {
  const provider = getPaymentProviderById(providerId);
  const dva = await provider.assignDedicatedAccount({
    phone,
    firstName: user.kycFirstName ?? user.displayName ?? undefined,
    lastName: user.kycLastName ?? undefined,
    bvn,
  });
  await setUserDva(
    user.id,
    dva.accountNumber,
    dva.bankName,
    dva.customerReference,
    dva.provider
  );
  return getOrCreateUser(phone);
}

/** Try Paystack, then Monnify — whichever succeeds first. */
export async function assignWalletFundingAccount(
  phone: string,
  user: User,
  bvn?: string
): Promise<User> {
  const attempts: PaymentProviderId[] = [];
  if (paystackProvider.isConfigured()) attempts.push("paystack");
  if (monnifyProvider.isConfigured()) attempts.push("monnify");

  let lastError: Error | null = null;
  let monnifyNeedsBvn = false;

  for (const providerId of attempts) {
    if (providerId === "monnify" && !bvn) {
      monnifyNeedsBvn = true;
      continue;
    }
    try {
      return await assignViaProvider(providerId, phone, user, bvn);
    } catch (err) {
      if (err instanceof Error && err.message === "MONNIFY_BVN_REQUIRED") {
        monnifyNeedsBvn = true;
        continue;
      }
      lastError = err instanceof Error ? err : new Error(String(err));
      console.warn(
        `DVA assignment via ${providerId} failed:`,
        lastError.message
      );
    }
  }

  if (monnifyNeedsBvn && !bvn) {
    throw new Error("MONNIFY_BVN_REQUIRED");
  }
  throw lastError ?? new Error("DVA_ASSIGNMENT_FAILED");
}
