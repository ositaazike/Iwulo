import { AccountType, type User } from "@prisma/client";
import { prisma } from "../db/client.js";

export type LoginAccountKind = "personal" | "business";

const PERSONAL_PATTERNS = [
  /\bpersonal\b/i,
  /\bfor myself\b/i,
  /\bfor me\b/i,
];

const BUSINESS_PATTERNS = [
  /\bbusiness\b/i,
  /\bmerchant\b/i,
  /\bshop\b/i,
  /\bstore\b/i,
  /\bpos\b/i,
];

export function parseAccountTypeFromText(text: string): AccountType | null {
  const normalized = text.trim();
  if (!normalized) return null;

  const businessHit = BUSINESS_PATTERNS.some((pattern) => pattern.test(normalized));
  const personalHit = PERSONAL_PATTERNS.some((pattern) => pattern.test(normalized));

  if (businessHit && !personalHit) return AccountType.BUSINESS;
  if (personalHit && !businessHit) return AccountType.PERSONAL;
  return null;
}

export function loginMessageForKind(kind: LoginAccountKind): string {
  return kind === "business" ? "Hi iwulo — business account" : "Hi iwulo — personal account";
}

export function accountTypeFromKind(kind: LoginAccountKind): AccountType {
  return kind === "business" ? AccountType.BUSINESS : AccountType.PERSONAL;
}

export function isBusinessAccount(user: Pick<User, "accountType">): boolean {
  return user.accountType === AccountType.BUSINESS;
}

export function needsAccountTypeChoice(user: Pick<User, "accountType" | "onboardingCompletedAt">): boolean {
  return !user.accountType && !user.onboardingCompletedAt;
}

export async function setUserAccountType(userId: string, accountType: AccountType): Promise<User> {
  return prisma.user.update({
    where: { id: userId },
    data: { accountType },
  });
}

export async function applyAccountTypeFromMessage(user: User, text: string): Promise<User> {
  const parsed = parseAccountTypeFromText(text);
  if (!parsed || user.accountType === parsed) return user;
  return setUserAccountType(user.id, parsed);
}

const LOGIN_KEYWORDS = ["login", "log in", "sign in", "signin"];
const SIGNUP_KEYWORDS = [
  "sign up",
  "signup",
  "register",
  "create account",
  "open account",
  "new account",
  "join iwulo",
  "get started",
  "start iwulo",
];

export function matchesLoginSignupIntent(text: string): boolean {
  const normalized = text.toLowerCase().trim().replace(/_/g, " ");
  return (
    LOGIN_KEYWORDS.some((kw) => normalized.includes(kw)) ||
    SIGNUP_KEYWORDS.some((kw) => normalized.includes(kw))
  );
}

export function accountTypeLabel(
  accountType: AccountType,
  labels: { personal: string; business: string }
): string {
  return accountType === AccountType.BUSINESS ? labels.business : labels.personal;
}

export function normalizeNgPhoneInput(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("234") && digits.length === 13) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `234${digits.slice(1)}`;
  if (digits.length === 10 && /^[789]/.test(digits)) return `234${digits}`;
  return null;
}
