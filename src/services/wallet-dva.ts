import type { User } from "@prisma/client";
import { getOrCreateUser, setUserDva } from "../db/session.js";
import { getPaymentProvider } from "./payments/index.js";

export async function assignWalletFundingAccount(
  phone: string,
  user: User,
  bvn?: string
): Promise<User> {
  const provider = getPaymentProvider();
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
