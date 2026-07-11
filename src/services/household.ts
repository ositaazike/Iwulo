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
  ) {
    super(message);
    this.name = "HouseholdError";
  }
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
      await tx.household.delete({ where: { id: membership.householdId } });
    }
  });
}

export function memberDisplayName(displayName?: string | null, phone?: string): string {
  return firstNameFromProfile(displayName) ?? phone?.slice(-4) ?? "Member";
}

export async function isHouseholdAdmin(userId: string): Promise<boolean> {
  const membership = await prisma.householdMember.findUnique({ where: { userId } });
  return membership?.role === HouseholdRole.ADMIN;
}
