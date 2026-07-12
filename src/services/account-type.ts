import { AccountType, type User } from "@prisma/client";
import { prisma } from "../db/client.js";

export type LoginAccountKind = "personal" | "business";

const BUSINESS_PATTERNS = [
  /\bbusiness\b/i,
  /\bmerchant\b/i,
  /\bshop\b/i,
  /\bstore\b/i,
  /\bpos\b/i,
  /\bopen business\b/i,
];

export function parseAccountTypeFromText(text: string): AccountType | null {
  const normalized = text.trim();
  if (!normalized) return null;

  const businessHit = BUSINESS_PATTERNS.some((pattern) => pattern.test(normalized));
  if (businessHit) return AccountType.BUSINESS;
  return null;
}

export function loginMessageForKind(kind: LoginAccountKind): string {
  return kind === "business" ? "Hi iwulo — business account" : "Hi iwulo";
}

export function accountTypeFromKind(kind: LoginAccountKind): AccountType {
  return kind === "business" ? AccountType.BUSINESS : AccountType.PERSONAL;
}

export function isBusinessAccount(user: Pick<User, "accountType">): boolean {
  return user.accountType === AccountType.BUSINESS;
}

/** Personal is implicit — null means personal until user opens a business account. */
export function isPersonalAccount(user: Pick<User, "accountType">): boolean {
  return user.accountType !== AccountType.BUSINESS;
}

export async function setUserAccountType(userId: string, accountType: AccountType): Promise<User> {
  return prisma.user.update({
    where: { id: userId },
    data: { accountType },
  });
}

/** Set personal when the user funds their wallet (or starts funding). Skips business accounts. */
export async function ensurePersonalAccount(user: User): Promise<User> {
  if (user.accountType) return user;
  return setUserAccountType(user.id, AccountType.PERSONAL);
}

export async function applyAccountTypeFromMessage(user: User, text: string): Promise<User> {
  const parsed = parseAccountTypeFromText(text);
  if (!parsed || parsed !== AccountType.BUSINESS || user.accountType === AccountType.BUSINESS) {
    return user;
  }
  return setUserAccountType(user.id, parsed);
}

export function normalizeNgPhoneInput(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("234") && digits.length === 13) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `234${digits.slice(1)}`;
  if (digits.length === 10 && /^[789]/.test(digits)) return `234${digits}`;
  return null;
}
