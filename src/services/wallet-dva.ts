import type { User } from "@prisma/client";
import { getOrCreateUser, setUserDva } from "../db/session.js";
import {
  chooseDedicatedAccountProvider,
  getPaymentProviderById,
  lockExplicitPaymentRoute,
  markPaymentRouteCompleted,
  markPaymentRouteFailed,
  type PaymentProviderId,
} from "./payments/index.js";

async function assignViaProvider(
  providerId: PaymentProviderId,
  phone: string,
  user: User,
  bvn?: string
): Promise<User> {
  const routeReference = `DVA_${user.id}`;
  const provider = await lockExplicitPaymentRoute({
    reference: routeReference,
    useCase: "dedicated_account",
    amountKobo: 0,
    providerId,
  });

  try {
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
    await markPaymentRouteCompleted(routeReference, providerId);
    return getOrCreateUser(phone);
  } catch (error) {
    await markPaymentRouteFailed(routeReference, providerId, error);
    throw error;
  }
}

/**
 * Deterministically select one DVA provider before making an upstream request.
 * We intentionally do NOT try a second provider after an API/network failure:
 * the first provider may have created the account even if our response was lost.
 */
export async function assignWalletFundingAccount(
  phone: string,
  user: User,
  bvn?: string
): Promise<User> {
  const providerId = await chooseDedicatedAccountProvider({ bvn });
  return assignViaProvider(providerId, phone, user, bvn);
}
