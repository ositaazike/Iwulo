import { TransactionStatus, TransactionType, type User } from "@prisma/client";
import { prisma } from "../db/client.js";
import { getMonthlySpending, getLastMonthSpending } from "./spending.js";

const MIN_PURCHASES_FOR_CADENCE = 2;
const CADENCE_BUFFER_DAYS = 2;
const NUDGE_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_WINDOW_MS = 24 * 60 * 60 * 1000;

import type { MessageKey } from "../i18n/index.js";

export type NudgeType =
  | "electricity_due"
  | "airtime_due"
  | "wallet_low"
  | "spend_tip";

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
