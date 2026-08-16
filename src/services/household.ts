import crypto from "node:crypto";
import { HouseholdRole } from "@prisma/client";
import { prisma } from "../db/client.js";
import { firstNameFromProfile } from "../utils/greeting.js";

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_INVITE_ATTEMPTS = 8;

function generateInviteCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += INVITE_ALPHABET[crypto.randomInt(0, INVITE_ALPHABET.length)];
  }
  return code;
}

export class HouseholdError extends Error {
  constructor(
    message: string,
    readonly code:
      | "ALREADY_IN_HOUSEHOLD"
      | "NOT_IN_HOUSEHOLD"
      | "INVALID_CODE"
      | "NOT_ADMIN"
      | "ADMIN_CANNOT_LEAVE"
      | "NAME_REQUIRED"
      | "NO_TRANSFER_TARGET"
      | "AMOUNT_INVALID"
      | "INSUFFICIENT_WALLET"
  ) {
    super(message);
    this.name = "HouseholdError";
  }
}

/** Pull a household name out of chatty text like "rename it to Azike Family". */
export function extractHouseholdNameFromUtterance(raw: string): string | null {
  const text = raw.trim().replace(/^["']|["']$/g, "");
  if (!text) return null;

  const patterns = [
    /(?:rename|change|update|set)\s+(?:(?:my|the|our|it|this|that)\s+)?(?:(?:household|family|group|home)\s+)?(?:name\s+)?(?:to|as)\s+["']?(.+?)["']?\s*$/i,
    /(?:call|name)\s+(?:it|us|this|the\s+(?:household|family|group))\s+["']?(.+?)["']?\s*$/i,
    /(?:new\s+name|name\s+it|make\s+it)\s+(?:is\s+|to\s+)?["']?(.+?)["']?\s*$/i,
    /^to\s+["']?(.+?)["']?\s*$/i,
  ];

  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (m?.[1]) {
      const name = m[1].trim().replace(/[.!?]+$/, "");
      if (name.length >= 2) return name.slice(0, 48);
    }
  }

  // Plain name (no command verbs) — used when already in name-entry state
  if (
    !/\b(rename|change|update|create|join|leave|budget|please|help)\b/i.test(text) &&
    text.length >= 2 &&
    text.length <= 48
  ) {
    return text;
  }

  return null;
}

/** Friendly name suggestions from the user's profile. */
export function suggestHouseholdNames(user: {
  displayName?: string | null;
  kycFirstName?: string | null;
  kycLastName?: string | null;
}): string[] {
  const suggestions: string[] = [];
  const last = user.kycLastName?.trim();
  const first =
    firstNameFromProfile(user.displayName) ?? user.kycFirstName?.trim() ?? null;

  if (last && last.length >= 2) {
    suggestions.push(`${last} Family`);
  }
  if (first && first.length >= 2) {
    suggestions.push(`${first}'s Home`);
    if (!last) suggestions.push(`${first} Family`);
  }
  suggestions.push("Our Home");

  const seen = new Set<string>();
  return suggestions.filter((s) => {
    const key = s.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
}

export async function getUserHouseholdMembership(userId: string) {
  return prisma.householdMember.findUnique({
    where: { userId },
    include: {
      household: {
        include: {
          members: {
            include: { user: true },
            orderBy: { joinedAt: "asc" },
          },
        },
      },
    },
  });
}

export async function renameHousehold(userId: string, name: string) {
  const trimmed = name.trim().slice(0, 48);
  if (!trimmed || trimmed.length < 2) {
    throw new HouseholdError("Household name is required", "NAME_REQUIRED");
  }

  const membership = await prisma.householdMember.findUnique({
    where: { userId },
    include: { household: true },
  });
  if (!membership) {
    throw new HouseholdError("Not in a household", "NOT_IN_HOUSEHOLD");
  }
  if (membership.role !== HouseholdRole.ADMIN) {
    throw new HouseholdError("Only the admin can rename the household", "NOT_ADMIN");
  }

  return prisma.household.update({
    where: { id: membership.householdId },
    data: { name: trimmed },
  });
}

export async function createHousehold(userId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 2) {
    throw new HouseholdError("Household name is required", "NAME_REQUIRED");
  }

  const existing = await prisma.householdMember.findUnique({ where: { userId } });
  if (existing) {
    throw new HouseholdError("User already belongs to a household", "ALREADY_IN_HOUSEHOLD");
  }

  for (let attempt = 0; attempt < MAX_INVITE_ATTEMPTS; attempt++) {
    const inviteCode = generateInviteCode();
    try {
      return await prisma.$transaction(async (tx) => {
        const household = await tx.household.create({
          data: {
            name: trimmed.slice(0, 48),
            inviteCode,
            createdById: userId,
          },
        });
        await tx.householdMember.create({
          data: {
            householdId: household.id,
            userId,
            role: HouseholdRole.ADMIN,
          },
        });
        return household;
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (message.includes("inviteCode") || message.includes("Unique constraint")) {
        continue;
      }
      throw err;
    }
  }

  throw new Error("Could not generate unique household invite code");
}

export async function joinHouseholdByCode(userId: string, rawCode: string) {
  const code = rawCode.trim().toUpperCase().replace(/\s+/g, "");
  if (code.length < 4) {
    throw new HouseholdError("Invalid invite code", "INVALID_CODE");
  }

  const existing = await prisma.householdMember.findUnique({ where: { userId } });
  if (existing) {
    throw new HouseholdError("User already belongs to a household", "ALREADY_IN_HOUSEHOLD");
  }

  const household = await prisma.household.findUnique({ where: { inviteCode: code } });
  if (!household) {
    throw new HouseholdError("Invalid invite code", "INVALID_CODE");
  }

  return prisma.householdMember.create({
    data: {
      householdId: household.id,
      userId,
      role: HouseholdRole.MEMBER,
    },
    include: { household: true },
  });
}

export async function leaveHousehold(userId: string) {
  const membership = await prisma.householdMember.findUnique({
    where: { userId },
    include: { household: { include: { members: true } } },
  });
  if (!membership) {
    throw new HouseholdError("Not in a household", "NOT_IN_HOUSEHOLD");
  }

  if (membership.role === HouseholdRole.ADMIN && membership.household.members.length > 1) {
    throw new HouseholdError("Admin must transfer ownership before leaving", "ADMIN_CANNOT_LEAVE");
  }

  await prisma.$transaction(async (tx) => {
    await tx.householdMember.delete({ where: { userId } });
    const remaining = await tx.householdMember.count({
      where: { householdId: membership.householdId },
    });
    if (remaining === 0) {
      await tx.householdMonthlyBudget.deleteMany({ where: { householdId: membership.householdId } });
      await tx.householdContribution.deleteMany({ where: { householdId: membership.householdId } });
      await tx.householdBill.deleteMany({ where: { householdId: membership.householdId } });
      await tx.householdExpense.deleteMany({ where: { householdId: membership.householdId } });
      await tx.household.delete({ where: { id: membership.householdId } });
    }
  });
}

/**
 * Promote another member to ADMIN and demote the current admin.
 * Caller must be the current ADMIN.
 */
export async function transferHouseholdAdmin(adminUserId: string, toUserId: string) {
  if (adminUserId === toUserId) {
    throw new HouseholdError("Pick another member", "NO_TRANSFER_TARGET");
  }

  const membership = await prisma.householdMember.findUnique({
    where: { userId: adminUserId },
    include: { household: { include: { members: true } } },
  });
  if (!membership) {
    throw new HouseholdError("Not in a household", "NOT_IN_HOUSEHOLD");
  }
  if (membership.role !== HouseholdRole.ADMIN) {
    throw new HouseholdError("Only the admin can transfer ownership", "NOT_ADMIN");
  }

  const target = membership.household.members.find((m) => m.userId === toUserId);
  if (!target) {
    throw new HouseholdError("That person is not in this household", "NO_TRANSFER_TARGET");
  }

  await prisma.$transaction(async (tx) => {
    await tx.householdMember.update({
      where: { userId: toUserId },
      data: { role: HouseholdRole.ADMIN },
    });
    await tx.householdMember.update({
      where: { userId: adminUserId },
      data: { role: HouseholdRole.MEMBER },
    });
  });

  return prisma.householdMember.findUnique({
    where: { userId: toUserId },
    include: { user: true, household: true },
  });
}

export function memberDisplayName(displayName?: string | null, phone?: string): string {
  return firstNameFromProfile(displayName) ?? phone?.slice(-4) ?? "Member";
}

export async function isHouseholdAdmin(userId: string): Promise<boolean> {
  const membership = await prisma.householdMember.findUnique({ where: { userId } });
  return membership?.role === HouseholdRole.ADMIN;
}

/** True if text looks like an iwulo household invite code. */
export function looksLikeInviteCode(raw: string): boolean {
  const code = raw.trim().toUpperCase().replace(/\s+/g, "");
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code);
}

export function extractInviteCode(raw: string): string | null {
  const trimmed = raw.trim();
  const joinMatch = trimmed.match(/^join\s+([A-HJ-NP-Z2-9]{4,10})$/i);
  if (joinMatch?.[1]) return joinMatch[1].toUpperCase();
  if (looksLikeInviteCode(trimmed)) return trimmed.toUpperCase();
  return null;
}
