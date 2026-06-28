import { KycStatus } from "@prisma/client";

/** Max wallet balance by verification tier (kobo). */
export const WALLET_LIMIT_KOBO: Record<KycStatus, number> = {
  [KycStatus.NONE]: 0,
  [KycStatus.PHONE_MATCHED]: 5_000_000,
  [KycStatus.BANK_VERIFIED]: 100_000_000,
};

export function getWalletLimitKobo(status: KycStatus): number {
  return WALLET_LIMIT_KOBO[status];
}

export function kycStatusLabel(status: KycStatus): string {
  switch (status) {
    case KycStatus.BANK_VERIFIED:
      return "Verified";
    case KycStatus.PHONE_MATCHED:
      return "Basic";
    default:
      return "Unverified";
  }
}
