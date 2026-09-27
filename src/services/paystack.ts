import { env, paystackBaseUrl } from "../config/env.js";
import { hmacSha512Hex, timingSafeEqualHex } from "../security/payment-security.js";
import { phoneToEmail } from "../utils/helpers.js";

interface PaystackResponse<T> {
  status: boolean;
  message: string;
  data: T;
}

interface DedicatedAccountData {
  bank: { name: string; slug: string };
  account_number: string;
  account_name: string;
  customer: { customer_code: string; email: string };
}

interface ChargeData {
  reference: string;
  status: string;
  amount: number;
  account_number?: string;
  bank?: { name: string; slug: string };
  account_expires_at?: string;
  qr_code?: string;
  url?: string;
}

function paystackSecretKey(): string {
  const key = env.PAYSTACK_SECRET_KEY?.trim();
  if (!key) throw new Error("PAYSTACK_NOT_CONFIGURED");
  return key;
}

function paystackHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${paystackSecretKey()}`,
    "Content-Type": "application/json",
  };
}

export function isPaystackTestMode(): boolean {
  return env.PAYSTACK_SECRET_KEY?.trim().startsWith("sk_test") ?? true;
}

async function paystackRequest<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<PaystackResponse<T>> {
  const res = await fetch(`${paystackBaseUrl}${path}`, {
    method,
    headers: paystackHeaders(),
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = (await res.json()) as PaystackResponse<T>;
  if (!data.status) {
    throw new Error(data.message ?? "Paystack request failed");
  }
  return data;
}

export function verifyPaystackSignature(
  rawBody: string,
  signature: string | undefined
): boolean {
  const secret =
    env.PAYSTACK_WEBHOOK_SECRET?.trim() ?? env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret || !signature) return false;
  const hash = hmacSha512Hex(secret, rawBody);
  return timingSafeEqualHex(hash, signature);
}

export async function assignDedicatedAccount(params: {
  phone: string;
  firstName?: string;
  lastName?: string;
}): Promise<DedicatedAccountData> {
  const email = phoneToEmail(params.phone);
  const response = await paystackRequest<DedicatedAccountData>(
    "POST",
    "/dedicated_account/assign",
    {
      email,
      first_name: params.firstName ?? "iwulo",
      last_name: params.lastName ?? "User",
      phone: params.phone,
      preferred_bank: env.VTPASS_SANDBOX ? "test-bank" : "wema-bank",
      country: "NG",
    }
  );
  return response.data;
}

interface InitializeData {
  authorization_url: string;
  access_code: string;
  reference: string;
}

export async function initializePaymentLink(params: {
  email: string;
  amountKobo: number;
  reference: string;
  metadata?: Record<string, unknown>;
  callbackUrl?: string;
}): Promise<InitializeData> {
  const body: Record<string, unknown> = {
    email: params.email,
    amount: params.amountKobo,
    reference: params.reference,
    metadata: params.metadata,
  };
  if (params.callbackUrl) body.callback_url = params.callbackUrl;

  const response = await paystackRequest<InitializeData>(
    "POST",
    "/transaction/initialize",
    body
  );
  return response.data;
}

export async function initializeVisaQrCharge(params: {
  email: string;
  amountKobo: number;
  reference: string;
  metadata?: Record<string, unknown>;
}): Promise<ChargeData> {
  const response = await paystackRequest<ChargeData>("POST", "/charge", {
    email: params.email,
    amount: params.amountKobo,
    reference: params.reference,
    currency: "NGN",
    metadata: params.metadata,
    qr: { provider: "visa" },
  });
  return response.data;
}

export async function generateCheckoutQrPng(checkoutUrl: string): Promise<Buffer> {
  const QRCode = await import("qrcode");
  return QRCode.toBuffer(checkoutUrl, { type: "png", margin: 2, width: 512 });
}

export async function initializeBankTransferCharge(params: {
  email: string;
  amountKobo: number;
  reference: string;
  metadata?: Record<string, unknown>;
}): Promise<ChargeData> {
  const response = await paystackRequest<ChargeData>("POST", "/charge", {
    email: params.email,
    amount: params.amountKobo,
    reference: params.reference,
    bank_transfer: {
      account_expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    },
    metadata: params.metadata,
  });
  return response.data;
}

export async function verifyTransaction(reference: string): Promise<ChargeData> {
  const response = await paystackRequest<ChargeData>(
    "GET",
    `/transaction/verify/${encodeURIComponent(reference)}`
  );
  return response.data;
}

export interface PaystackWebhookEvent {
  event: string;
  data: {
    reference: string;
    amount: number;
    status: string;
    customer?: { email: string };
    metadata?: Record<string, unknown>;
    transfer_code?: string;
    authorization?: { account_number?: string };
    dedicated_account?: { account_number?: string };
    account_number?: string;
  };
}

export function parsePaystackWebhook(rawBody: string): PaystackWebhookEvent {
  return JSON.parse(rawBody) as PaystackWebhookEvent;
}

export interface TransferRecipientData {
  recipient_code: string;
  details: { account_number: string; bank_name: string };
}

export async function createTransferRecipient(params: {
  name: string;
  accountNumber: string;
  bankCode: string;
}): Promise<TransferRecipientData> {
  const response = await paystackRequest<TransferRecipientData>(
    "POST",
    "/transferrecipient",
    {
      type: "nuban",
      name: params.name,
      account_number: params.accountNumber,
      bank_code: params.bankCode,
      currency: "NGN",
    }
  );
  return response.data;
}

export interface TransferInitData {
  transfer_code: string;
  reference: string;
  status: string;
}

export async function initiateTransfer(params: {
  amountKobo: number;
  recipientCode: string;
  reason: string;
  reference: string;
}): Promise<TransferInitData> {
  const response = await paystackRequest<TransferInitData>("POST", "/transfer", {
    source: "balance",
    amount: params.amountKobo,
    recipient: params.recipientCode,
    reason: params.reason,
    reference: params.reference,
  });
  return response.data;
}

export interface PaystackBank {
  id: number;
  name: string;
  slug: string;
  code: string;
}

export interface BvnResolveData {
  first_name: string;
  last_name: string;
  mobile: string;
  dob: string;
  bvn: string;
}

export interface BvnMatchData {
  bvn: string;
  is_blacklisted: boolean;
  account_number: boolean;
  first_name: boolean;
  last_name: boolean;
  middle_name?: boolean;
}

export async function listNigerianBanks(): Promise<PaystackBank[]> {
  const response = await paystackRequest<PaystackBank[]>(
    "GET",
    "/bank?country=nigeria&perPage=100"
  );
  return response.data.sort((a, b) => a.name.localeCompare(b.name));
}

export async function resolveBvn(bvn: string): Promise<BvnResolveData> {
  const response = await paystackRequest<BvnResolveData>(
    "GET",
    `/bank/resolve_bvn/${encodeURIComponent(bvn)}`
  );
  return response.data;
}

export async function matchBvnToAccount(params: {
  bvn: string;
  accountNumber: string;
  bankCode: string;
  firstName?: string;
  lastName?: string;
}): Promise<BvnMatchData> {
  const response = await paystackRequest<BvnMatchData>("POST", "/bvn/match", {
    bvn: params.bvn,
    account_number: params.accountNumber,
    bank_code: params.bankCode,
    first_name: params.firstName,
    last_name: params.lastName,
  });
  return response.data;
}
