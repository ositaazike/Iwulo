import crypto from "node:crypto";
import { KycStatus, type User } from "@prisma/client";
import { env } from "../config/env.js";
import { getWalletLimitKobo } from "../constants/kyc.js";
import { prisma } from "../db/client.js";
import { matchBvnToAccount, resolveBvn } from "./paystack.js";

export function hashBvn(bvn: string): string {
  const secret = env.PII_HASH_SECRET?.trim();
  if (!secret) throw new Error("PII_HASH_SECRET_NOT_CONFIGURED");
  return crypto
    .createHmac("sha256", secret)
    .update(bvn.trim(), "utf8")
    .digest("hex");
}

export function normalizeNgPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("234") && digits.length >= 13) {
    return `0${digits.slice(3)}`;
  }
  if (digits.length === 10 && /^[789]/.test(digits)) {
    return `0${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits;
  }
  return digits;
}

export function phonesMatch(a: string, b: string): boolean {
  const na = normalizeNgPhone(a);
  const nb = normalizeNgPhone(b);
  if (na === nb) return true;
  return na.slice(-10) === nb.slice(-10) && na.slice(-10).length === 10;
}

export function maskName(firstName: string, lastName: string): string {
  const mask = (part: string) => {
    const trimmed = part.trim();
    if (!trimmed) return "***";
    if (trimmed.length <= 1) return `${trimmed}***`;
    return `${trimmed[0]}${"*".repeat(Math.min(trimmed.length - 1, 3))}`;
  };
  return `${mask(firstName)} ${mask(lastName)}`.trim();
}

function parseDobInput(input: string): Date | null {
  const cleaned = input.trim().replace(/[./]/g, "-");
  const parts = cleaned.split("-").map((p) => p.trim());
  if (parts.length !== 3) return null;

  let day: number;
  let month: number;
  let year: number;

  if (parts[0].length === 4) {
    year = Number(parts[0]);
    month = Number(parts[1]);
    day = Number(parts[2]);
  } else {
    day = Number(parts[0]);
    month = Number(parts[1]);
    year = Number(parts[2]);
    if (year < 100) year += year > 30 ? 1900 : 2000;
  }

  if (!day || !month || !year) return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

function parsePaystackDob(dob: string): Date | null {
  const cleaned = dob.trim();
  const iso = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }
  const dmy = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
  }
  const parsed = Date.parse(cleaned);
  if (!Number.isNaN(parsed)) return new Date(parsed);
  return null;
}

export function dobMatches(userInput: string, bvnDob: string): boolean {
  const a = parseDobInput(userInput);
  const b = parsePaystackDob(bvnDob);
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isValidBvn(bvn: string): boolean {
  return /^\d{11}$/.test(bvn.trim());
}

export function isValidAccountNumber(account: string): boolean {
  return /^\d{10}$/.test(account.trim());
}

export async function lookupBvn(bvn: string) {
  return resolveBvn(bvn.trim());
}

export async function verifyBankAccountLink(params: {
  bvn: string;
  accountNumber: string;
  bankCode: string;
  firstName: string;
  lastName: string;
}) {
  const result = await matchBvnToAccount(params);
  return (
    result.account_number === true &&
    result.first_name === true &&
    result.last_name === true &&
    result.is_blacklisted !== true
  );
}

export async function markPhoneMatched(
  userId: string,
  params: {
    bvn: string;
    firstName: string;
    lastName: string;
  }
): Promise<User> {
  return prisma.user.update({
    where: { id: userId },
    data: {
      kycStatus: KycStatus.PHONE_MATCHED,
      bvnHash: hashBvn(params.bvn),
      bvnLast4: params.bvn.slice(-4),
      kycMaskedName: maskName(params.firstName, params.lastName),
      kycFirstName: params.firstName.trim(),
      kycLastName: params.lastName.trim(),
    },
  });
}

export async function markBankVerified(
  userId: string,
  params: {
    bvn: string;
    firstName: string;
    lastName: string;
    bankCode: string;
    bankName: string;
    accountNumber: string;
  }
): Promise<User> {
  return prisma.user.update({
    where: { id: userId },
    data: {
      kycStatus: KycStatus.BANK_VERIFIED,
      kycVerifiedAt: new Date(),
      bvnHash: hashBvn(params.bvn),
      bvnLast4: params.bvn.slice(-4),
      kycMaskedName: maskName(params.firstName, params.lastName),
      kycFirstName: params.firstName.trim(),
      kycLastName: params.lastName.trim(),
      kycBankCode: params.bankCode,
      kycBankName: params.bankName,
      kycBankAccountLast4: params.accountNumber.slice(-4),
      kycBankAccountNumber: params.accountNumber,
    },
  });
}

export function canFundWallet(user: User): boolean {
  return user.kycStatus !== KycStatus.NONE;
}

export function wouldExceedWalletLimit(user: User, creditKobo: number): boolean {
  const limit = getWalletLimitKobo(user.kycStatus);
  return user.walletBalanceKobo + creditKobo > limit;
}

export function walletLimitMessageAmount(status: KycStatus): number {
  return getWalletLimitKobo(status);
}

/** Test-only: mark user as fully verified without Paystack BVN flow. */
export async function simulateKycForTesting(phone: string): Promise<User> {
  const normalized = phone.replace(/\D/g, "");
  const existing = await prisma.user.findUnique({ where: { phone: normalized } });
  if (!existing) {
    throw new Error(`No user for phone ${normalized}. Message the bot first.`);
  }

  return prisma.user.update({
    where: { phone: normalized },
    data: {
      kycStatus: KycStatus.BANK_VERIFIED,
      kycVerifiedAt: new Date(),
      kycMaskedName: existing.kycMaskedName ?? "T*** U***",
      kycFirstName: existing.kycFirstName ?? "Test",
      kycLastName: existing.kycLastName ?? "User",
      bvnLast4: existing.bvnLast4 ?? "0000",
      bvnHash: existing.bvnHash ?? "simulated-kyc-hash",
      kycBankName: existing.kycBankName ?? "GTBank",
      kycBankCode: existing.kycBankCode ?? "058",
      kycBankAccountLast4: existing.kycBankAccountLast4 ?? "1234",
      kycBankAccountNumber: existing.kycBankAccountNumber ?? "0123456789",
      onboardingCompletedAt: existing.onboardingCompletedAt ?? new Date(),
    },
  });
}
