import { AccountType, type User } from "@prisma/client";
import { getOrCreateUser, getSession, updateSession } from "../db/session.js";
import { setUserAccountType, isBusinessAccount } from "./account-type.js";
import { canFundWallet } from "./kyc.js";
import { ensureMerchantPosCode } from "./merchant-pos.js";
import { assignWalletFundingAccount } from "./wallet-dva.js";

export type BusinessProvisionResult =
  | { status: "ready"; user: User; bankName: string; accountNumber: string }
  | { status: "needs_kyc"; user: User }
  | { status: "needs_bvn"; user: User }
  | { status: "contactless_only"; user: User };

export async function provisionBusinessAccount(
  phone: string,
  user: User,
  bvn?: string
): Promise<BusinessProvisionResult> {
  let current =
    user.accountType === AccountType.BUSINESS
      ? user
      : await setUserAccountType(user.id, AccountType.BUSINESS);

  current = await ensureMerchantPosCode(current);

  if (current.dvaAccountNumber && current.dvaBankName) {
    return {
      status: "ready",
      user: current,
      bankName: current.dvaBankName,
      accountNumber: current.dvaAccountNumber,
    };
  }

  if (!canFundWallet(current)) {
    return { status: "needs_kyc", user: current };
  }

  try {
    current = await assignWalletFundingAccount(phone, current, bvn);
    if (current.dvaAccountNumber && current.dvaBankName) {
      return {
        status: "ready",
        user: current,
        bankName: current.dvaBankName,
        accountNumber: current.dvaAccountNumber,
      };
    }
  } catch (err) {
    if (err instanceof Error && err.message === "MONNIFY_BVN_REQUIRED") {
      return { status: "needs_bvn", user: current };
    }
    console.warn(
      "Business settlement account provisioning failed:",
      err instanceof Error ? err.message : err
    );
  }

  return { status: "contactless_only", user: current };
}

/** Provision a business account if the user is business and has no settlement account yet. */
export async function provisionBusinessAccountIfNeeded(
  phone: string,
  user: User,
  bvn?: string
): Promise<BusinessProvisionResult | null> {
  if (!isBusinessAccount(user)) return null;
  if (user.dvaAccountNumber) return null;
  return provisionBusinessAccount(phone, user, bvn);
}
