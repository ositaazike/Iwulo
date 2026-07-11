import { ConversationState } from "@prisma/client";
import { prisma } from "../db/client.js";
import type { SessionContext } from "../constants/discos.js";
import { getContext, updateSession } from "../db/session.js";
import { sendFlowNavigation } from "./navigation.js";

/** Send "Need to go back or switch?" only after this much silence (ms). */
export const NAVIGATION_IDLE_MS = 4 * 60 * 1000;

const NAVIGATION_CHECK_INTERVAL_MS = 60 * 1000;

const ACTIVE_FLOW_STATES: ConversationState[] = [
  ConversationState.SELECT_DISCO,
  ConversationState.SELECT_METER_TYPE,
  ConversationState.ENTER_METER,
  ConversationState.CONFIRM_METER,
  ConversationState.SELECT_TELCO,
  ConversationState.ENTER_RECIPIENT_PHONE,
  ConversationState.SELECT_DATA_PLAN,
  ConversationState.ENTER_AMOUNT,
  ConversationState.REVIEW_ORDER,
  ConversationState.FUND_WALLET,
  ConversationState.KYC_ENTER_BVN,
  ConversationState.KYC_CONFIRM_DOB,
  ConversationState.KYC_CONFIRM_IDENTITY,
  ConversationState.KYC_SELECT_BANK,
  ConversationState.KYC_ENTER_ACCOUNT,
  ConversationState.BUDGET_MENU,
  ConversationState.BUDGET_SELECT_TIER,
  ConversationState.BUDGET_ENTER_INCOME,
  ConversationState.BUDGET_ENTER_AMOUNT,
  ConversationState.BUDGET_CONFIRM,
  ConversationState.BUDGET_HOUSEHOLD_NAME,
  ConversationState.BUDGET_HOUSEHOLD_JOIN,
];

export async function touchSessionActivity(sessionId: string, context: SessionContext) {
  await updateSession(sessionId, {
    context: {
      ...context,
      lastActivityAt: new Date().toISOString(),
      lastNavigationNudgeAt: undefined,
    },
  });
}

export async function runNavigationIdleCheck(): Promise<void> {
  const now = Date.now();
  const sessions = await prisma.conversationSession.findMany({
    where: {
      state: { in: ACTIVE_FLOW_STATES },
      expiresAt: { gt: new Date() },
    },
    include: { user: true },
  });

  for (const session of sessions) {
    const context = getContext(session);
    if (context.lastNavigationNudgeAt) continue;

    const lastActivity = context.lastActivityAt
      ? new Date(context.lastActivityAt).getTime()
      : session.updatedAt.getTime();

    if (now - lastActivity < NAVIGATION_IDLE_MS) continue;

    await sendFlowNavigation(session.user.phone, session.user);
    await updateSession(session.id, {
      context: {
        ...context,
        lastNavigationNudgeAt: new Date().toISOString(),
      },
    });
  }
}

export function startNavigationIdleChecker() {
  const tick = () => {
    runNavigationIdleCheck().catch((err) => {
      console.error("Navigation idle check failed:", err);
    });
  };

  tick();
  return setInterval(tick, NAVIGATION_CHECK_INTERVAL_MS);
}
