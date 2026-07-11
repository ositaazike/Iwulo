/** Where converted value lands after airtime sell or crypto off-ramp. */
export type PayoutDestination = "bank" | "spend_balance";

export const PAYOUT_DESTINATION_BANK = "payout_bank";
export const PAYOUT_DESTINATION_SPEND = "payout_spend";

export function parsePayoutDestination(input: string): PayoutDestination | null {
  if (input === PAYOUT_DESTINATION_BANK) return "bank";
  if (input === PAYOUT_DESTINATION_SPEND) return "spend_balance";
  // Legacy airtime sell button ids
  if (input === "pay_wallet") return "spend_balance";
  if (input === "payout_wallet") return "spend_balance";
  if (input === "payout_bank") return "bank";
  return null;
}

export function airtimePayoutMethodFromDestination(
  destination: PayoutDestination
): "wallet" | "bank" {
  return destination === "spend_balance" ? "wallet" : "bank";
}
