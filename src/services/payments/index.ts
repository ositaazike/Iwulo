import { env } from "../../config/env.js";
import { fincraProvider } from "./fincra-provider.js";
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

export { fincraProvider } from "./fincra-provider.js";
export { monnifyProvider } from "./monnify-provider.js";
export { paystackProvider } from "./paystack-provider.js";
export * from "./router.js";

const providers: Record<PaymentProviderId, PaymentProvider> = {
  paystack: paystackProvider,
  monnify: monnifyProvider,
  fincra: fincraProvider,
};

export function resolvePaymentProviderId(): PaymentProviderId {
  const setting = env.PAYMENT_PROVIDER ?? "auto";

  if (setting === "monnify") {
    if (!monnifyProvider.isConfigured()) throw new Error("PAYMENT_PROVIDER_MONNIFY_NOT_CONFIGURED");
    return "monnify";
  }

  if (setting === "fincra") {
    if (!fincraProvider.isConfigured()) throw new Error("PAYMENT_PROVIDER_FINCRA_NOT_CONFIGURED");
    return "fincra";
  }

  if (setting === "paystack") {
    if (!paystackProvider.isConfigured()) throw new Error("PAYMENT_PROVIDER_PAYSTACK_NOT_CONFIGURED");
    return "paystack";
  }

  // Legacy synchronous resolver. New checkout flows should use the routed async API.
  if (monnifyProvider.isConfigured()) return "monnify";
  if (paystackProvider.isConfigured()) return "paystack";
  if (fincraProvider.isConfigured()) return "fincra";
  throw new Error("NO_PAYMENT_PROVIDER_CONFIGURED");
}

export function getPaymentProvider(): PaymentProvider {
  return providers[resolvePaymentProviderId()]!;
}

export function getPaymentProviderById(id: PaymentProviderId): PaymentProvider {
  return providers[id];
}
