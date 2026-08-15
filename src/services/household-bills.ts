import { prisma } from "../db/client.js";
import { firstNameFromProfile } from "../utils/greeting.js";
import { HouseholdError, getUserHouseholdMembership, isHouseholdAdmin } from "./household.js";

const REMINDER_COOLDOWN_MS = 20 * 60 * 60 * 1000; // once per due day window

function lagosDay(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    day: "numeric",
  }).formatToParts(now);
  return Number(parts.find((p) => p.type === "day")?.value ?? now.getDate());
}

export function normalizeBillCategory(label: string): string {
  const lower = label.toLowerCase();
  if (/\b(light|nepa|electric|disco|ikedc|aedc|ekedc|phEDC|token)\b/i.test(lower)) {
    return "electricity";
  }
  if (/\b(airtime|recharge)\b/i.test(lower)) return "airtime";
  if (/\b(data|wifi|internet)\b/i.test(lower)) return "data";
  if (/\b(school|jamb|waec|neco|education)\b/i.test(lower)) return "education";
  return "bills";
}

export async function createHouseholdBill(params: {
  userId: string;
  label: string;
  dueDay: number;
  assigneeId?: string | null;
  category?: string;
}) {
  const label = params.label.trim().slice(0, 48);
  if (label.length < 2) {
    throw new HouseholdError("Bill name is required", "NAME_REQUIRED");
  }
  const dueDay = Math.floor(params.dueDay);
  if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 28) {
    throw new HouseholdError("Due day must be 1–28", "NAME_REQUIRED");
  }

  const membership = await getUserHouseholdMembership(params.userId);
  if (!membership) {
    throw new HouseholdError("Not in a household", "NOT_IN_HOUSEHOLD");
  }
  if (!(await isHouseholdAdmin(params.userId))) {
    throw new HouseholdError("Only the admin can set bill reminders", "NOT_ADMIN");
  }

  let assigneeId = params.assigneeId ?? null;
  if (assigneeId) {
    const ok = membership.household.members.some((m) => m.userId === assigneeId);
    if (!ok) {
      throw new HouseholdError("Assignee must be a household member", "NOT_IN_HOUSEHOLD");
    }
  }

  return prisma.householdBill.create({
    data: {
      householdId: membership.householdId,
      label,
      category: params.category ?? normalizeBillCategory(label),
      dueDay,
      assigneeId,
      createdById: params.userId,
    },
    include: {
      assignee: {
        select: { id: true, displayName: true, kycFirstName: true, phone: true, language: true },
      },
    },
  });
}

export async function listActiveHouseholdBills(householdId: string) {
  return prisma.householdBill.findMany({
    where: { householdId, active: true },
    orderBy: [{ dueDay: "asc" }, { createdAt: "asc" }],
    include: {
      assignee: {
        select: { id: true, displayName: true, kycFirstName: true, phone: true, language: true },
      },
    },
  });
}

export async function findBillsDueForReminder(now = new Date()) {
  const day = lagosDay(now);
  const cutoff = new Date(Date.now() - REMINDER_COOLDOWN_MS);
  return prisma.householdBill.findMany({
    where: {
      active: true,
      dueDay: day,
      OR: [{ lastRemindedAt: null }, { lastRemindedAt: { lt: cutoff } }],
    },
    include: {
      household: { select: { id: true, name: true } },
      assignee: {
        select: {
          id: true,
          phone: true,
          displayName: true,
          kycFirstName: true,
          language: true,
          marketingOptOut: true,
        },
      },
    },
  });
}

export async function markBillReminded(billId: string) {
  return prisma.householdBill.update({
    where: { id: billId },
    data: { lastRemindedAt: new Date() },
  });
}

export function billAssigneeLabel(user: {
  displayName?: string | null;
  kycFirstName?: string | null;
  phone?: string | null;
} | null): string {
  if (!user) return "someone in the family";
  return (
    firstNameFromProfile(user.displayName) ??
    user.kycFirstName?.trim() ??
    user.phone?.slice(-4) ??
    "Member"
  );
}
