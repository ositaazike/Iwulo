import { env, fincraBaseUrl, isFincraConfigured } from "../config/env.js";
import { hmacSha512Hex, timingSafeEqualHex } from "../security/payment-security.js";

interface FincraEnvelope<T> {
  status?: boolean;
  message?: string;
  data?: T;
}

interface FincraCheckoutData {
  reference?: string;
  checkoutUrl?: string;
  checkout_url?: string;
  paymentUrl?: string;
  payment_url?: string;
  url?: string;
  link?: string;
  redirectUrl?: string;
  redirect_url?: string;
  [key: string]: unknown;
}

interface FincraVerifyData {
  status?: string;
  reference?: string;
  merchantReference?: string;
  MerchantReference?: string;
  amount?: number | string;
  amountReceived?: number | string;
  currency?: string;
  metadata?: Record<string, unknown>;
}

function requireConfig(): {
  publicKey: string;
  secretKey: string;
  webhookSecret: string;
  businessId: string;
} {
  if (!isFincraConfigured()) throw new Error("FINCRA_NOT_CONFIGURED");
  return {
    publicKey: env.FINCRA_PUBLIC_KEY!.trim(),
    secretKey: env.FINCRA_SECRET_KEY!.trim(),
    webhookSecret: env.FINCRA_WEBHOOK_SECRET!.trim(),
    businessId: env.FINCRA_BUSINESS_ID!.trim(),
  };
}

function koboToNaira(kobo: number): number {
  if (!Number.isInteger(kobo) || kobo <= 0) throw new Error("INVALID_PAYMENT_AMOUNT");
  if (kobo % 100 !== 0) throw new Error("FINCRA_REQUIRES_WHOLE_NAIRA");
  return kobo / 100;
}

function nairaToKobo(value: number | string | undefined): number {
  const amount = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(amount)) return 0;
  return Math.round((amount as number) * 100);
}

function checkoutUrlFrom(value: unknown, depth = 0): string | null {
  if (!value || depth > 3) return null;
  if (typeof value === "string" && /^https:\/\//i.test(value)) return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = checkoutUrlFrom(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value !== "object") return null;
  const obj = value as Record<string, unknown>;
  const preferred = [
    "checkoutUrl",
    "checkout_url",
    "paymentUrl",
    "payment_url",
    "url",
    "link",
    "redirectUrl",
    "redirect_url",
  ];
  for (const key of preferred) {
    const candidate = obj[key];
    if (typeof candidate === "string" && /^https:\/\//i.test(candidate)) {
      return candidate;
    }
  }
  for (const nested of Object.values(obj)) {
    const found = checkoutUrlFrom(nested, depth + 1);
    if (found) return found;
  }
  return null;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`FINCRA_INVALID_RESPONSE_${res.status}`);
  }
  if (!res.ok) {
    const message =
      typeof (data as { message?: unknown })?.message === "string"
        ? String((data as { message?: string }).message)
        : `HTTP_${res.status}`;
    throw new Error(`FINCRA_REQUEST_FAILED_${message.slice(0, 80)}`);
  }
  return data as T;
}

export function isFincraTestMode(): boolean {
  return env.FINCRA_SANDBOX !== false;
}

export async function initializeFincraCheckout(params: {
  email: string;
  amountKobo: number;
  reference: string;
  metadata?: Record<string, unknown>;
  callbackUrl?: string;
  customerName?: string;
}): Promise<{ reference: string; checkoutUrl: string }> {
  const cfg = requireConfig();
  const res = await fetch(`${fincraBaseUrl()}/checkout/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "api-key": cfg.secretKey,
      "x-pub-key": cfg.publicKey,
      "x-business-id": cfg.businessId,
    },
    body: JSON.stringify({
      currency: "NGN",
      amount: koboToNaira(params.amountKobo),
      customer: {
        name: (params.customerName ?? "Iwulo Customer").slice(0, 100),
        email: params.email,
      },
      paymentMethods: ["bank_transfer", "card"],
      defaultPaymentMethod: "bank_transfer",
      reference: params.reference,
      feeBearer: "business",
      settlementDestination: "wallet",
      ...(params.callbackUrl ? { redirectUrl: params.callbackUrl } : {}),
      metadata: params.metadata ?? {},
    }),
  });

  const envelope = await parseJsonResponse<FincraEnvelope<FincraCheckoutData> & FincraCheckoutData>(res);
  const url = checkoutUrlFrom(envelope.data ?? envelope);
  if (!url) throw new Error("FINCRA_CHECKOUT_URL_MISSING");
  const reference =
    envelope.data?.reference ??
    (typeof envelope.reference === "string" ? envelope.reference : undefined) ??
    params.reference;
  return { reference, checkoutUrl: url };
}

export async function verifyFincraPayment(reference: string): Promise<{
  reference: string;
  status: string;
  amountKobo: number;
  currency: string;
  metadata?: Record<string, unknown>;
}> {
  const cfg = requireConfig();
  const res = await fetch(
    `${fincraBaseUrl()}/checkout/payments/merchant-reference/${encodeURIComponent(reference)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        "api-key": cfg.secretKey,
        "x-business-id": cfg.businessId,
      },
    }
  );
  const envelope = await parseJsonResponse<FincraEnvelope<FincraVerifyData> & FincraVerifyData>(res);
  const data = envelope.data ?? envelope;
  return {
    reference:
      data.reference ??
      data.merchantReference ??
      data.MerchantReference ??
      reference,
    status: String(data.status ?? "").toLowerCase(),
    amountKobo: nairaToKobo(data.amount),
    currency: String(data.currency ?? "NGN").toUpperCase(),
    metadata: data.metadata,
  };
}

export function verifyFincraSignature(
  rawBody: string,
  signature: string | undefined
): boolean {
  const secret = env.FINCRA_WEBHOOK_SECRET?.trim();
  if (!secret || !signature) return false;
  return timingSafeEqualHex(hmacSha512Hex(secret, rawBody), signature);
}

export interface FincraWebhookPayload {
  event?: string;
  data?: {
    reference?: string;
    merchantReference?: string;
    MerchantReference?: string;
    amount?: number | string;
    amountReceived?: number | string;
    currency?: string;
    status?: string;
    metadata?: Record<string, unknown>;
  };
}

export function parseFincraWebhook(rawBody: string): FincraWebhookPayload {
  return JSON.parse(rawBody) as FincraWebhookPayload;
}
