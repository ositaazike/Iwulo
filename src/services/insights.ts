import { TransactionStatus, TransactionType, type User } from "@prisma/client";
import { prisma } from "../db/client.js";
import { getMonthlySpending, getLastMonthSpending } from "./spending.js";
import { getBudgetStatus, getHouseholdBudgetStatus } from "./budget.js";
import { getUserHouseholdMembership } from "./household.js";
import { formatNaira } from "../utils/helpers.js";
import type { MessageKey } from "../i18n/index.js";

const MIN_PURCHASES_FOR_CADENCE = 2;
const CADENCE_BUFFER_DAYS = 2;
const NUDGE_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_WINDOW_MS = 24 * 60 * 60 * 1000;
const ENVELOPE_WARN_PCT = 90;

export type NudgeType =
  | "electricity_due"
  | "airtime_due"
  | "wallet_low"
  | "spend_tip"
  | "envelope_overspend"
  | "goal_checkin"
  | "ledger_quiet";

export interface UserNudge {
  type: NudgeType;
  messageKey: MessageKey;
  params: Record<string, string>;
}

export interface PurchaseCadence {
  avgIntervalDays: number;
  daysSinceLast: number;
  lastAmountKobo: number;
}

async function getCompletedByType(userId: string, type: TransactionType) {
  return prisma.transaction.findMany({
    where: { userId, type, status: TransactionStatus.COMPLETED },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
}

function computeCadence(transactions: { createdAt: Date; amountKobo: number }[]): PurchaseCadence | null {
  if (transactions.length < MIN_PURCHASES_FOR_CADENCE) return null;

  const sorted = [...transactions].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const intervals: number[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const days =
      (sorted[i].createdAt.getTime() - sorted[i + 1].createdAt.getTime()) / (24 * 60 * 60 * 1000);
    if (days > 0 && days < 90) intervals.push(days);
  }
  if (intervals.length === 0) return null;

  const avgIntervalDays = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const daysSinceLast = (Date.now() - sorted[0].createdAt.getTime()) / (24 * 60 * 60 * 1000);

  return {
    avgIntervalDays: Math.round(avgIntervalDays),
    daysSinceLast: Math.round(daysSinceLast),
    lastAmountKobo: sorted[0].amountKobo,
  };
}

function lagosDayOfMonth(reference = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Lagos",
      day: "numeric",
    }).format(reference)
  );
}

export async function getSpendingRecommendation(userId: string): Promise<string | null> {
  const current = await getMonthlySpending(userId);
  if (current.totalCount === 0) return null;

  const lastMonthTotal = await getLastMonthSpending(userId);
  if (lastMonthTotal > 0 && current.grandTotalKobo > lastMonthTotal * 1.2) {
    const pct = Math.round(((current.grandTotalKobo - lastMonthTotal) / lastMonthTotal) * 100);
    if (current.airtime.totalKobo > current.data.totalKobo * 2) {
      return `spendTipDataBundle:${pct}`;
    }
    return `spendTipUp:${pct}`;
  }

  if (current.electricity.count >= 3 && current.airtime.count === 0) {
    return "spendTipTryAirtime";
  }

  return null;
}

async function buildBudgetAutopilotNudge(user: User): Promise<UserNudge | null> {
  const membership = await getUserHouseholdMembership(user.id);
  const status = membership
    ? await getHouseholdBudgetStatus(membership.householdId)
    : await getBudgetStatus(user.id);

  if (!status.hasBudget) return null;

  const day = lagosDayOfMonth();

  for (const [envelope, target, spent] of [
    ["needs", status.needsKobo, status.envelopeSpent.needs],
    ["wants", status.wantsKobo, status.envelopeSpent.wants],
  ] as const) {
    if (target <= 0) continue;
    const pct = Math.round((spent / target) * 100);
    if (pct >= ENVELOPE_WARN_PCT) {
      return {
        type: "envelope_overspend",
        messageKey: "nudgeEnvelopeOverspend",
        params: {
          envelope,
          pct: String(pct),
          spent: formatNaira(spent),
          target: formatNaira(target),
        },
      };
    }
  }

  if (day >= 14 && day <= 18 && status.goalLabel) {
    const target =
      status.goalTargetKobo && status.goalTargetKobo > 0
        ? status.goalTargetKobo
        : status.savingsKobo;
    if (target > 0) {
      const expectedByMid = Math.round(target * (day / 30));
      const progress = status.envelopeSpent.savings;
      if (progress < expectedByMid * 0.7) {
        return {
          type: "goal_checkin",
          messageKey: "nudgeGoalCheckin",
          params: {
            goal: status.goalLabel,
            progress: formatNaira(progress),
            target: formatNaira(target),
          },
        };
      }
    }
  }

  if (membership && day >= 10 && day <= 20) {
    const { start } = (() => {
      const ymd = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Lagos",
        year: "numeric",
        month: "2-digit",
      }).format(new Date());
      const [y, m] = ymd.split("-");
      return { start: new Date(Date.UTC(Number(y), Number(m) - 1, 1)) };
    })();
    const ledgerCount = await prisma.householdExpense.count({
      where: {
        householdId: membership.householdId,
        status: "CONFIRMED",
        source: { not: "TXN_LINKED" },
        occurredAt: { gte: start },
      },
    });
    if (ledgerCount < 2) {
      return {
        type: "ledger_quiet",
        messageKey: "nudgeLedgerQuiet",
        params: {},
      };
    }
  }

  return null;
}

export async function buildProactiveNudge(user: User): Promise<UserNudge | null> {
  if (user.marketingOptOut) return null;

  if (
    user.lastProactiveNudgeAt &&
    Date.now() - user.lastProactiveNudgeAt.getTime() < NUDGE_COOLDOWN_MS
  ) {
    return null;
  }

  if (
    !user.lastInboundAt ||
    Date.now() - user.lastInboundAt.getTime() > SESSION_WINDOW_MS
  ) {
    return null;
  }

  const autopilot = await buildBudgetAutopilotNudge(user);
  if (autopilot) return autopilot;

  const electricityTx = await getCompletedByType(user.id, TransactionType.ELECTRICITY);
  const elecCadence = computeCadence(electricityTx);
  if (
    elecCadence &&
    elecCadence.daysSinceLast >= elecCadence.avgIntervalDays + CADENCE_BUFFER_DAYS
  ) {
    return {
      type: "electricity_due",
      messageKey: "nudgeElectricityDue",
      params: {
        days: String(elecCadence.daysSinceLast),
        usual: String(elecCadence.avgIntervalDays),
      },
    };
  }

  const airtimeTx = await getCompletedByType(user.id, TransactionType.AIRTIME);
  const airCadence = computeCadence(airtimeTx);
  if (
    airCadence &&
    airCadence.daysSinceLast >= airCadence.avgIntervalDays + CADENCE_BUFFER_DAYS
  ) {
    return {
      type: "airtime_due",
      messageKey: "nudgeAirtimeDue",
      params: {
        days: String(airCadence.daysSinceLast),
        usual: String(airCadence.avgIntervalDays),
      },
    };
  }

  if (user.walletBalanceKobo < 50_000 && electricityTx.length >= 2) {
    return {
      type: "wallet_low",
      messageKey: "nudgeWalletLow",
      params: {},
    };
  }

  const tip = await getSpendingRecommendation(user.id);
  if (tip?.startsWith("spendTipUp:")) {
    return {
      type: "spend_tip",
      messageKey: "nudgeSpendTipUp",
      params: { pct: tip.split(":")[1] ?? "0" },
    };
  }

  return null;
}

export async function findUsersForProactiveNudges(limit = 50): Promise<User[]> {
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const sessionSince = new Date(Date.now() - SESSION_WINDOW_MS);

  return prisma.user.findMany({
    where: {
      marketingOptOut: false,
      lastInboundAt: { gte: sessionSince },
      OR: [
        { lastProactiveNudgeAt: null },
        { lastProactiveNudgeAt: { lt: new Date(Date.now() - NUDGE_COOLDOWN_MS) } },
      ],
      transactions: {
        some: {
          status: TransactionStatus.COMPLETED,
          createdAt: { gte: since },
        },
      },
    },
    take: limit,
  });
}
