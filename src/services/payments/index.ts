import { env } from "../../config/env.js";
import { monnifyProvider } from "./monnify-provider.js";
import { paystackProvider } from "./paystack-provider.js";
import type { PaymentProvider, PaymentProviderId } from "./types.js";

export type {
  BankTransferChargeResult,
  CheckoutResult,
  DedicatedAccountResult,
  PaymentProvider,
  PaymentProviderId,
  PayoutResult,
  VisaQrChargeResult,
} from "./types.js";

export { monnifyProvider } from "./monnify-provider.js";
export { paystackProvider } from "./paystack-provider.js";

const providers: Record<PaymentProviderId, PaymentProvider> = {
  paystack: paystackProvider,
  monnify: monnifyProvider,
};

export function resolvePaymentProviderId(): PaymentProviderId {
  const setting = env.PAYMENT_PROVIDER ?? "auto";

  if (setting === "monnify") {
    if (monnifyProvider.isConfigured()) return "monnify";
    console.warn("PAYMENT_PROVIDER=monnify but Monnify credentials missing — using Paystack");
    return "paystack";
  }

  if (setting === "paystack") {
    return "paystack";
  }

  // auto: Paystack when configured; otherwise Monnify
  if (paystackProvider.isConfigured()) return "paystack";
  if (monnifyProvider.isConfigured()) return "monnify";
  return "paystack";
}

export function getPaymentProvider(): PaymentProvider {
  return providers[resolvePaymentProviderId()]!;
}

export function getPaymentProviderById(id: PaymentProviderId): PaymentProvider {
  return providers[id];
}
