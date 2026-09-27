import { PaymentRouteStatus, Prisma } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../db/client.js";
import { safeProviderErrorCode } from "../../security/payment-security.js";
import { fincraProvider } from "./fincra-provider.js";
import { monnifyProvider } from "./monnify-provider.js";
import { paystackProvider } from "./paystack-provider.js";
import type { PaymentProvider, PaymentProviderId } from "./types.js";

export type PaymentUseCase =
  | "collection"
  | "bill_checkout"
  | "wallet_funding"
  | "dedicated_account";

type Capability = "checkout" | "dedicated_account" | "bank_transfer";

const providers: Record<PaymentProviderId, PaymentProvider> = {
  paystack: paystackProvider,
  monnify: monnifyProvider,
  fincra: fincraProvider,
};

function providerOrder(): PaymentProviderId[] {
  const valid = new Set<PaymentProviderId>(["paystack", "monnify", "fincra"]);
  const parsed = env.PAYMENT_PROVIDER_ORDER.split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item): item is PaymentProviderId => valid.has(item as PaymentProviderId));
  return parsed.length > 0 ? Array.from(new Set(parsed)) : ["monnify", "fincra", "paystack"];
}

function supports(provider: PaymentProvider, capability: Capability, amountKobo: number): boolean {
  if (capability === "dedicated_account") return provider.supportsDedicatedAccount();
  if (!provider.canInitializeAmount(amountKobo)) return false;
  if (capability === "checkout") return provider.supportsCheckout();
  return provider.supportsBankTransferCharge();
}

async function circuitOpen(providerId: PaymentProviderId): Promise<boolean> {
  const health = await prisma.paymentProviderHealth.findUnique({
    where: { provider: providerId },
  });
  return !!(health?.circuitOpenUntil && health.circuitOpenUntil.getTime() > Date.now());
}

export async function recordProviderSuccess(providerId: PaymentProviderId): Promise<void> {
  await prisma.paymentProviderHealth.upsert({
    where: { provider: providerId },
    create: {
      provider: providerId,
      consecutiveFailures: 0,
      lastSuccessAt: new Date(),
    },
    update: {
      consecutiveFailures: 0,
      circuitOpenUntil: null,
      lastSuccessAt: new Date(),
    },
  });
}

export async function recordProviderFailure(
  providerId: PaymentProviderId,
  error: unknown
): Promise<void> {
  const current = await prisma.paymentProviderHealth.findUnique({
    where: { provider: providerId },
  });
  const failures = (current?.consecutiveFailures ?? 0) + 1;
  const open =
    failures >= env.PAYMENT_PROVIDER_FAILURE_THRESHOLD
      ? new Date(Date.now() + env.PAYMENT_PROVIDER_COOLDOWN_SECONDS * 1000)
      : current?.circuitOpenUntil ?? null;

  await prisma.paymentProviderHealth.upsert({
    where: { provider: providerId },
    create: {
      provider: providerId,
      consecutiveFailures: failures,
      circuitOpenUntil: open,
      lastFailureAt: new Date(),
    },
    update: {
      consecutiveFailures: failures,
      circuitOpenUntil: open,
      lastFailureAt: new Date(),
    },
  });

  console.warn("Payment provider failure", {
    provider: providerId,
    failure: safeProviderErrorCode(error),
    consecutiveFailures: failures,
    circuitOpenUntil: open?.toISOString() ?? null,
  });
}

async function chooseProvider(params: {
  capability: Capability;
  amountKobo: number;
}): Promise<PaymentProviderId> {
  if (env.PAYMENT_PROVIDER !== "auto") {
    const fixed = env.PAYMENT_PROVIDER as PaymentProviderId;
    const provider = providers[fixed];
    if (!provider?.isConfigured()) throw new Error(`PAYMENT_PROVIDER_${fixed.toUpperCase()}_NOT_CONFIGURED`);
    if (!supports(provider, params.capability, params.amountKobo)) {
      throw new Error(`PAYMENT_PROVIDER_${fixed.toUpperCase()}_UNSUPPORTED`);
    }
    if (await circuitOpen(fixed)) throw new Error(`PAYMENT_PROVIDER_${fixed.toUpperCase()}_CIRCUIT_OPEN`);
    return fixed;
  }

  for (const id of providerOrder()) {
    const provider = providers[id];
    if (!provider.isConfigured()) continue;
    if (!supports(provider, params.capability, params.amountKobo)) continue;
    if (await circuitOpen(id)) continue;
    return id;
  }

  throw new Error("NO_HEALTHY_PAYMENT_PROVIDER");
}

export async function lockPaymentRoute(params: {
  reference: string;
  useCase: PaymentUseCase;
  amountKobo: number;
  capability: Capability;
}): Promise<{ providerId: PaymentProviderId; provider: PaymentProvider }> {
  const existing = await prisma.paymentRoute.findUnique({
    where: { reference: params.reference },
  });
  if (existing) {
    if (existing.amountKobo !== params.amountKobo || existing.useCase !== params.useCase) {
      throw new Error("PAYMENT_ROUTE_INTEGRITY_MISMATCH");
    }
    const providerId = existing.provider as PaymentProviderId;
    const provider = providers[providerId];
    if (!provider || !provider.isConfigured()) {
      throw new Error("PAYMENT_ROUTE_PROVIDER_UNAVAILABLE");
    }
    return { providerId, provider };
  }

  const providerId = await chooseProvider({
    capability: params.capability,
    amountKobo: params.amountKobo,
  });

  try {
    await prisma.paymentRoute.create({
      data: {
        reference: params.reference,
        provider: providerId,
        useCase: params.useCase,
        amountKobo: params.amountKobo,
        status: PaymentRouteStatus.INITIATING,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const raced = await prisma.paymentRoute.findUniqueOrThrow({
        where: { reference: params.reference },
      });
      const racedId = raced.provider as PaymentProviderId;
      return { providerId: racedId, provider: providers[racedId] };
    }
    throw error;
  }

  return { providerId, provider: providers[providerId] };
}

export async function lockExplicitPaymentRoute(params: {
  reference: string;
  useCase: PaymentUseCase;
  amountKobo: number;
  providerId: PaymentProviderId;
}): Promise<PaymentProvider> {
  const existing = await prisma.paymentRoute.findUnique({
    where: { reference: params.reference },
  });
  if (existing) {
    if (
      existing.provider !== params.providerId ||
      existing.amountKobo !== params.amountKobo ||
      existing.useCase !== params.useCase
    ) {
      throw new Error("PAYMENT_ROUTE_INTEGRITY_MISMATCH");
    }
    return providers[params.providerId];
  }

  await prisma.paymentRoute.create({
    data: {
      reference: params.reference,
      provider: params.providerId,
      useCase: params.useCase,
      amountKobo: params.amountKobo,
      status: PaymentRouteStatus.INITIATING,
    },
  });
  return providers[params.providerId];
}

export async function markPaymentRouteActive(
  reference: string,
  providerId: PaymentProviderId
): Promise<void> {
  await prisma.paymentRoute.update({
    where: { reference },
    data: { status: PaymentRouteStatus.ACTIVE, failureCode: null },
  });
  await recordProviderSuccess(providerId);
}

export async function markPaymentRouteFailed(
  reference: string,
  providerId: PaymentProviderId,
  error: unknown
): Promise<void> {
  await prisma.paymentRoute.update({
    where: { reference },
    data: {
      status: PaymentRouteStatus.FAILED,
      failureCode: safeProviderErrorCode(error),
    },
  });
  await recordProviderFailure(providerId, error);
}

export async function initializeRoutedCheckout(params: {
  reference: string;
  useCase: PaymentUseCase;
  email: string;
  amountKobo: number;
  metadata?: Record<string, unknown>;
  callbackUrl?: string;
  customerName?: string;
}): Promise<{ checkoutUrl: string; reference: string; providerId: PaymentProviderId }> {
  const { providerId, provider } = await lockPaymentRoute({
    reference: params.reference,
    useCase: params.useCase,
    amountKobo: params.amountKobo,
    capability: "checkout",
  });

  try {
    const result = await provider.initializePaymentLink({
      email: params.email,
      amountKobo: params.amountKobo,
      reference: params.reference,
      metadata: {
        ...(params.metadata ?? {}),
        iwulo_payment_provider: providerId,
        iwulo_reference: params.reference,
      },
      callbackUrl: params.callbackUrl,
      customerName: params.customerName,
    });

    if (result.reference !== params.reference) {
      throw new Error("PAYMENT_PROVIDER_REFERENCE_MISMATCH");
    }

    await markPaymentRouteActive(params.reference, providerId);

    return { ...result, providerId };
  } catch (error) {
    await markPaymentRouteFailed(params.reference, providerId, error);
    // Intentionally do not retry this reference on another provider. The upstream
    // may have accepted the request even if our connection failed before a response.
    throw error;
  }
}

export async function initializeRoutedBankTransfer(params: {
  reference: string;
  useCase: PaymentUseCase;
  email: string;
  amountKobo: number;
  metadata?: Record<string, unknown>;
  customerName?: string;
}): Promise<{
  reference: string;
  accountNumber: string;
  bankName: string;
  expiresAt?: Date;
  providerId: PaymentProviderId;
}> {
  const { providerId, provider } = await lockPaymentRoute({
    reference: params.reference,
    useCase: params.useCase,
    amountKobo: params.amountKobo,
    capability: "bank_transfer",
  });

  try {
    const result = await provider.initializeBankTransferCharge({
      email: params.email,
      amountKobo: params.amountKobo,
      reference: params.reference,
      metadata: {
        ...(params.metadata ?? {}),
        iwulo_payment_provider: providerId,
        iwulo_reference: params.reference,
      },
      customerName: params.customerName,
    });

    if (result.reference !== params.reference) {
      throw new Error("PAYMENT_PROVIDER_REFERENCE_MISMATCH");
    }

    await markPaymentRouteActive(params.reference, providerId);
    return { ...result, providerId };
  } catch (error) {
    await markPaymentRouteFailed(params.reference, providerId, error);
    // Same safety rule as checkout: never try another provider after an
    // ambiguous upstream request using this reference.
    throw error;
  }
}

export async function validateInboundPayment(params: {
  providerId: PaymentProviderId;
  reference: string;
  amountKobo: number;
}): Promise<boolean> {
  const route = await prisma.paymentRoute.findUnique({
    where: { reference: params.reference },
  });
  if (route) {
    if (route.provider !== params.providerId) return false;
    if (route.amountKobo !== params.amountKobo) return false;
  }

  const tx = await prisma.transaction.findUnique({
    where: { reference: params.reference },
  });
  if (tx && tx.amountKobo !== params.amountKobo) return false;

  return true;
}

export async function markPaymentRouteCompleted(
  reference: string,
  providerId: PaymentProviderId
): Promise<void> {
  const route = await prisma.paymentRoute.findUnique({ where: { reference } });
  if (!route) return;
  if (route.provider !== providerId) throw new Error("PAYMENT_ROUTE_PROVIDER_MISMATCH");
  await prisma.paymentRoute.update({
    where: { reference },
    data: {
      status: PaymentRouteStatus.COMPLETED,
      completedAt: new Date(),
    },
  });
  await recordProviderSuccess(providerId);
}

export async function chooseDedicatedAccountProvider(params: {
  amountKobo?: number;
  bvn?: string;
}): Promise<PaymentProviderId> {
  const amountKobo = params.amountKobo ?? 10_000;
  const order = env.PAYMENT_PROVIDER === "auto"
    ? providerOrder()
    : [env.PAYMENT_PROVIDER as PaymentProviderId];

  for (const id of order) {
    const provider = providers[id];
    if (!provider?.isConfigured() || !provider.supportsDedicatedAccount()) continue;
    if (id === "monnify" && !params.bvn) continue;
    if (!provider.canInitializeAmount(amountKobo)) continue;
    if (await circuitOpen(id)) continue;
    return id;
  }

  if (monnifyProvider.isConfigured() && !params.bvn) {
    throw new Error("MONNIFY_BVN_REQUIRED");
  }
  throw new Error("NO_HEALTHY_DVA_PROVIDER");
}
