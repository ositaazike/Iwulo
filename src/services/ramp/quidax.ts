import crypto from "node:crypto";
import { env, getQuidaxRampPrivateKey } from "../../config/env.js";

export type QuidaxNetwork = "bep20" | "trc20";
export type QuidaxAsset = "usdt";

interface QuidaxEnvelope<T> {
  status: string;
  message: string;
  data: T;
}

export interface SellQuote {
  fee: string;
  to_amount: string;
}

export interface InitiateOffRampData {
  public_id: string;
  from_currency: string;
  to_currency: string;
  to_amount: string;
  from_amount: string;
  reference: string;
  merchant_reference: string;
  status: string;
}

export interface DepositAddressData {
  id: string;
  address: string;
  tag: string | null;
  network: string;
  currency: string;
  status: string;
}

export interface OffRampTransactionData {
  public_id: string;
  status: string;
  mode: string;
  from_currency: string;
  to_currency: string;
  from_amount: string;
  to_amount: string;
  network: string;
  merchant_reference: string;
  error_message: string | null;
  crypto_deposit?: {
    txid?: string;
    status: string;
    amount: string;
  };
  fiat_payout?: {
    amount: string;
    status: string;
    currency: string;
    processor_fee: string | null;
  };
}

function baseUrl(): string {
  const url = env.QUIDAX_RAMP_BASE_URL ?? "https://ramp-be.quidax.io/api/v1/merchants";
  return url.endsWith("/") ? url : `${url}/`;
}

function privateKey(): string {
  const key = getQuidaxRampPrivateKey();
  if (!key) throw new Error("QUIDAX_NOT_CONFIGURED");
  return key;
}

function headers(): Record<string, string> {
  return {
    "x-private-key": privateKey(),
    "Content-Type": "application/json",
  };
}

async function quidaxRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${baseUrl()}${path.replace(/^\//, "")}`, {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = (await res.json()) as QuidaxEnvelope<T>;
  if (payload.status !== "ok" || !payload.data) {
    throw new Error(payload.message ?? "Quidax request failed");
  }
  return payload.data;
}

export function quidaxWebhookSecret(): string | undefined {
  const explicit = env.QUIDAX_WEBHOOK_SECRET?.trim();
  if (explicit) return explicit;
  return getQuidaxRampPrivateKey();
}

export function verifyQuidaxSignature(
  rawBody: string,
  signature: string | undefined
): boolean {
  const secret = quidaxWebhookSecret();
  if (!secret || !signature) return false;
  const hash = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return hash === signature;
}

export function isQuidaxConfigured(): boolean {
  return !!getQuidaxRampPrivateKey();
}

export async function getSellQuote(params: {
  token: QuidaxAsset;
  tokenAmount: string;
  network: QuidaxNetwork;
  currency?: string;
}): Promise<SellQuote> {
  const query = new URLSearchParams({
    token: params.token,
    currency: params.currency ?? "ngn",
    token_amount: params.tokenAmount,
    token_network: params.network,
  });
  return quidaxRequest<SellQuote>("GET", `purchase_quotes/sell?${query.toString()}`);
}

export async function initiateOffRamp(params: {
  merchantReference: string;
  fromCurrency: QuidaxAsset;
  toCurrency?: string;
  fromAmount: string;
  network: QuidaxNetwork;
  customer: {
    email: string;
    firstName: string;
    lastName: string;
  };
}): Promise<InitiateOffRampData> {
  return quidaxRequest<InitiateOffRampData>("POST", "custodial/off_ramp_transactions/initiate", {
    merchant_reference: params.merchantReference,
    from_currency: params.fromCurrency,
    to_currency: params.toCurrency ?? "ngn",
    from_amount: params.fromAmount,
    network: params.network,
    customer: {
      email: params.customer.email,
      first_name: params.customer.firstName,
      last_name: params.customer.lastName,
    },
  });
}

export async function addOffRampBankAccount(params: {
  merchantReference: string;
  bankCode: string;
  accountNumber: string;
  currencyCode?: string;
}): Promise<void> {
  await quidaxRequest(
    "POST",
    `custodial/off_ramp_transactions/${encodeURIComponent(params.merchantReference)}/bank_account`,
    {
      bank_code: params.bankCode,
      account_number: params.accountNumber,
      currency_code: params.currencyCode ?? "ngn",
    }
  );
}

export async function confirmOffRamp(merchantReference: string): Promise<DepositAddressData> {
  return quidaxRequest<DepositAddressData>(
    "POST",
    `custodial/off_ramp_transactions/${encodeURIComponent(merchantReference)}/confirm`
  );
}

export async function refreshOffRamp(params: {
  merchantReference: string;
  fromCurrency: QuidaxAsset;
  toCurrency?: string;
  fromAmount: string;
  network: QuidaxNetwork;
}): Promise<InitiateOffRampData> {
  return quidaxRequest<InitiateOffRampData>(
    "PUT",
    `custodial/off_ramp_transactions/${encodeURIComponent(params.merchantReference)}/refresh`,
    {
      from_currency: params.fromCurrency,
      to_currency: params.toCurrency ?? "ngn",
      from_amount: params.fromAmount,
      network: params.network,
    }
  );
}

export async function fetchOffRampTransaction(
  reference: string
): Promise<OffRampTransactionData> {
  return quidaxRequest<OffRampTransactionData>(
    "GET",
    `off_ramp_transaction/${encodeURIComponent(reference)}`
  );
}

export function ngnStringToKobo(ngn: string): number {
  const amount = parseFloat(ngn);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round(amount * 100);
}
