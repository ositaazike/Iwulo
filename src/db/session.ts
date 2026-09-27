import { ConversationState, Prisma, type User } from "@prisma/client";
import { prisma } from "../db/client.js";
import type { SessionContext } from "../constants/discos.js";
import { SESSION_TTL_MS } from "../constants/discos.js";

export async function getOrCreateUser(phone: string, displayName?: string): Promise<User> {
  return prisma.user.upsert({
    where: { phone },
    create: { phone, displayName: displayName?.trim() || undefined },
    update: displayName?.trim() ? { displayName: displayName.trim() } : {},
  });
}

export async function getSession(userId: string) {
  const now = new Date();
  let session = await prisma.conversationSession.findFirst({
    where: { userId, expiresAt: { gt: now } },
    orderBy: { updatedAt: "desc" },
  });

  if (!session) {
    session = await prisma.conversationSession.create({
      data: {
        userId,
        state: ConversationState.IDLE,
        context: {},
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });
  }

  return session;
}

export async function updateSession(
  sessionId: string,
  updates: {
    state?: ConversationState;
    context?: SessionContext;
  }
) {
  const data: Prisma.ConversationSessionUpdateInput = {
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  };

  if (updates.state !== undefined) data.state = updates.state;
  if (updates.context !== undefined) {
    data.context = updates.context as Prisma.InputJsonValue;
  }

  return prisma.conversationSession.update({
    where: { id: sessionId },
    data,
  });
}

export function getContext(session: { context: unknown }): SessionContext {
  return (session.context as SessionContext) ?? {};
}

export async function resetSession(sessionId: string) {
  return updateSession(sessionId, {
    state: ConversationState.IDLE,
    context: {},
  });
}

export async function updateUserWallet(
  userId: string,
  deltaKobo: number
): Promise<number> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { walletBalanceKobo: { increment: deltaKobo } },
  });
  return user.walletBalanceKobo;
}

export async function deductWallet(
  userId: string,
  amountKobo: number
): Promise<boolean> {
  const result = await prisma.user.updateMany({
    where: { id: userId, walletBalanceKobo: { gte: amountKobo } },
    data: { walletBalanceKobo: { decrement: amountKobo } },
  });
  return result.count > 0;
}

export async function setUserDva(
  userId: string,
  accountNumber: string,
  bankName: string,
  customerReference: string,
  provider: "paystack" | "monnify" | "fincra" = "paystack"
) {
  const data: {
    dvaAccountNumber: string;
    dvaBankName: string;
    dvaProvider: string;
    paystackCustomerCode?: string;
    monnifyAccountReference?: string;
  } = {
    dvaAccountNumber: accountNumber,
    dvaBankName: bankName,
    dvaProvider: provider,
  };

  if (provider === "monnify") {
    data.monnifyAccountReference = customerReference;
  } else {
    data.paystackCustomerCode = customerReference;
  }

  return prisma.user.update({
    where: { id: userId },
    data,
  });
}

export async function setUserLanguage(userId: string, language: string) {
  return prisma.user.update({
    where: { id: userId },
    data: { language },
  });
}

export async function syncUserDisplayName(userId: string, profileName?: string) {
  const name = profileName?.trim();
  if (!name) return;
  await prisma.user.update({
    where: { id: userId },
    data: { displayName: name },
  });
}

export async function touchUserInbound(userId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { lastInboundAt: new Date() },
  });
}

export async function setMarketingOptOut(userId: string, optOut: boolean) {
  await prisma.user.update({
    where: { id: userId },
    data: { marketingOptOut: optOut },
  });
}
