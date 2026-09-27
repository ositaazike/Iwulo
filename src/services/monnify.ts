import { env, isMonnifyConfigured, monnifyBaseUrl } from "../config/env.js";
import { publicBaseUrl } from "../config/app.js";
import { hmacSha512Hex, timingSafeEqualHex } from "../security/payment-security.js";

interface MonnifyEnvelope<T> {
  requestSuccessful: boolean;
  responseMessage: string;
  responseCode: string;
  responseBody: T;
}

interface AuthBody {
  accessToken: string;
  expiresIn: number;
}

interface ReservedAccountBody {
  accountReference: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  bankCode: string;
  reservationReference?: string;
}

interface InitTransactionBody {
  transactionReference: string;
  paymentReference: string;
  checkoutUrl: string;
  enabledPaymentMethod?: string[];
}

interface BankTransferBody {
  accountNumber: string;
  accountName: string;
  bankName: string;
  bankCode: string;
  accountDurationSeconds?: number;
}

interface DisbursementBody {
  amount: number;
  reference: string;
  status: string;
  totalFee?: number;
  transactionDescription?: string;
}

interface TransactionStatusBody {
  paymentReference: string;
  paymentStatus: string;
  amountPaid: number;
  metaData?: Record<string, unknown>;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

function koboToNaira(kobo: number): number {
  return Math.round(kobo) / 100;
}

function nairaToKobo(amount: number | string): number {
  const n = typeof amount === "string" ? parseFloat(amount) : amount;
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function isMonnifyTestMode(): boolean {
  return env.MONNIFY_SANDBOX !== false;
}

export { nairaToKobo };

async function getAccessToken(): Promise<string> {
  if (!isMonnifyConfigured()) {
    throw new Error("Monnify is not configured");
  }

  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.token;
  }

  const credentials = Buffer.from(
    `${env.MONNIFY_API_KEY!.trim()}:${env.MONNIFY_SECRET_KEY!.trim()}`
  ).toString("base64");

  const res = await fetch(`${monnifyBaseUrl()}/api/v1/auth/login`, {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}` },
  });

  const data = (await res.json()) as MonnifyEnvelope<AuthBody>;
  if (!data.requestSuccessful || !data.responseBody?.accessToken) {
    throw new Error(data.responseMessage ?? "Monnify authentication failed");
  }

  cachedToken = {
    token: data.responseBody.accessToken,
    expiresAt: Date.now() + data.responseBody.expiresIn * 1000,
  };
  return cachedToken.token;
}

async function monnifyRequest<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(`${monnifyBaseUrl()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = (await res.json()) as MonnifyEnvelope<T>;
  if (!data.requestSuccessful) {
    throw new Error(data.responseMessage ?? `Monnify ${path} failed`);
  }
  return data.responseBody;
}

export function verifyMonnifySignature(
  rawBody: string,
  signature: string | undefined
): boolean {
  if (!signature || !env.MONNIFY_SECRET_KEY) return false;
  const hash = hmacSha512Hex(env.MONNIFY_SECRET_KEY.trim(), rawBody);
  return timingSafeEqualHex(hash, signature);
}

export async function reserveMonnifyAccount(params: {
  phone: string;
  email: string;
  customerName: string;
  bvn: string;
}): Promise<ReservedAccountBody> {
  const accountReference = params.phone.replace(/\D/g, "");
  return monnifyRequest<ReservedAccountBody>(
    "POST",
    "/api/v2/bank-transfer/reserved-accounts",
    {
      accountReference,
      accountName: params.customerName.slice(0, 100),
      customerEmail: params.email,
      customerName: params.customerName.slice(0, 100),
      currencyCode: "NGN",
      contractCode: env.MONNIFY_CONTRACT_CODE!.trim(),
      customerBvn: params.bvn.trim(),
      getAllAvailableBanks: false,
    }
  );
}

export async function initializeMonnifyTransaction(params: {
  email: string;
  amountKobo: number;
  reference: string;
  customerName: string;
  description?: string;
  metadata?: Record<string, unknown>;
}): Promise<InitTransactionBody> {
  const redirectUrl = `${publicBaseUrl()}/legal/terms`;
  return monnifyRequest<InitTransactionBody>(
    "POST",
    "/api/v1/merchant/transactions/init-transaction",
    {
      amount: koboToNaira(params.amountKobo),
      customerName: params.customerName.slice(0, 100),
      customerEmail: params.email,
      paymentReference: params.reference,
      paymentDescription: params.description ?? "iwulo payment",
      contractCode: env.MONNIFY_CONTRACT_CODE!.trim(),
      redirectUrl,
      currencyCode: "NGN",
      metaData: params.metadata ?? {},
    }
  );
}

export async function initializeMonnifyBankTransfer(params: {
  transactionReference: string;
}): Promise<BankTransferBody> {
  return monnifyRequest<BankTransferBody>(
    "POST",
    `/api/v1/merchant/bank-transfer/init-payment`,
    {
      transactionReference: params.transactionReference,
    }
  );
}

export async function verifyMonnifyTransaction(
  paymentReference: string
): Promise<TransactionStatusBody> {
  return monnifyRequest<TransactionStatusBody>(
    "GET",
    `/api/v2/transactions/${encodeURIComponent(paymentReference)}`
  );
}

export async function initiateMonnifySingleTransfer(params: {
  amountKobo: number;
  reference: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  narration: string;
}): Promise<DisbursementBody> {
  return monnifyRequest<DisbursementBody>(
    "POST",
    "/api/v2/disbursements/single",
    {
      amount: koboToNaira(params.amountKobo),
      reference: params.reference,
      narration: params.narration.slice(0, 200),
      destinationBankCode: params.bankCode,
      destinationAccountNumber: params.accountNumber,
      destinationAccountName: params.accountName.slice(0, 100),
      currency: "NGN",
    }
  );
}

export interface MonnifyWebhookPayload {
  eventType?: string;
  eventData?: {
    transactionReference?: string;
    paymentReference?: string;
    amountPaid?: string | number;
    paymentStatus?: string;
    product?: { type?: string; reference?: string };
    customer?: { email?: string; name?: string };
    metaData?: Record<string, unknown>;
  };
  /** Legacy flat transaction completion shape */
  transactionReference?: string;
  paymentReference?: string;
  amountPaid?: string | number;
  paymentStatus?: string;
  product?: { type?: string; reference?: string };
  customer?: { email?: string; name?: string };
  metaData?: Record<string, unknown>;
}

export function parseMonnifyWebhook(rawBody: string): MonnifyWebhookPayload {
  return JSON.parse(rawBody) as MonnifyWebhookPayload;
}

export function normalizeMonnifyPaymentEvent(payload: MonnifyWebhookPayload): {
  reference: string;
  amountKobo: number;
  status: string;
  productType?: string;
  accountReference?: string;
  customerEmail?: string;
  metadata?: Record<string, unknown>;
} | null {
  const data = payload.eventData ?? payload;
  const reference = data.paymentReference ?? data.transactionReference;
  if (!reference) return null;

  const amountRaw = data.amountPaid;
  const amountKobo =
    amountRaw !== undefined && amountRaw !== null
      ? nairaToKobo(amountRaw)
      : 0;

  return {
    reference,
    amountKobo,
    status: data.paymentStatus ?? "PAID",
    productType: data.product?.type,
    accountReference: data.product?.reference,
    customerEmail: data.customer?.email,
    metadata: data.metaData,
  };
}
