import { ConversationState, RiderStatus, type User } from "@prisma/client";
import { prisma } from "../db/client.js";
import { resetSession, updateSession } from "../db/session.js";
import type { InboundMessage } from "../services/whatsapp.js";
import { sendText } from "../services/whatsapp.js";
import { locationFromMessage } from "../utils/location.js";
import { getUserLanguage, t } from "../i18n/index.js";

function inputOf(msg: InboundMessage): string {
  return (msg.text ?? msg.buttonId ?? msg.listId ?? "").trim();
}

function isText(msg: InboundMessage): boolean {
  return msg.type === "text" && !!msg.text?.trim();
}

function isRiderApply(input: string): boolean {
  const lower = input.toLowerCase();
  return lower === "rider apply" || lower === "apply rider" || lower === "become rider";
}

function isRiderOnline(input: string): boolean {
  const lower = input.toLowerCase();
  return lower === "rider online" || lower === "go online";
}

function isRiderOffline(input: string): boolean {
  const lower = input.toLowerCase();
  return lower === "rider offline" || lower === "go offline";
}

function isRiderStatus(input: string): boolean {
  const lower = input.toLowerCase();
  return lower === "rider status" || lower === "my rider status";
}

export async function tryHandleRiderKeyword(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
): Promise<boolean> {
  if (!isText(msg)) return false;
  const input = inputOf(msg);
  const lang = getUserLanguage(user);

  if (isRiderApply(input)) {
    const profile = await prisma.riderProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, status: RiderStatus.APPLIED },
      update: {},
    });
    await sendText(
      phone,
      t(lang, "riderApplyReceived", {
        status: profile.status.toLowerCase(),
      })
    );
    return true;
  }

  if (isRiderStatus(input)) {
    const profile = await prisma.riderProfile.findUnique({ where: { userId: user.id } });
    if (!profile) {
      await sendText(phone, t(lang, "riderStatusNone"));
      return true;
    }
    const freshness = profile.lastLocationAt
      ? profile.lastLocationAt.toLocaleString("en-NG")
      : t(lang, "riderNever");
    await sendText(
      phone,
      t(lang, "riderStatusSummary", {
        status: profile.status.toLowerCase(),
        online: profile.isOnline ? t(lang, "riderOnline") : t(lang, "riderOffline"),
        lastLocation: freshness,
      })
    );
    return true;
  }

  if (isRiderOffline(input)) {
    await prisma.riderProfile.updateMany({
      where: { userId: user.id },
      data: { isOnline: false },
    });
    await resetSession(sessionId);
    await sendText(phone, t(lang, "riderOfflineSet"));
    return true;
  }

  if (isRiderOnline(input)) {
    const profile = await prisma.riderProfile.findUnique({ where: { userId: user.id } });
    if (!profile || (profile.status !== RiderStatus.ACTIVE && profile.status !== RiderStatus.PROBATION)) {
      await sendText(phone, t(lang, "riderNotApproved"));
      return true;
    }

    await updateSession(sessionId, {
      state: ConversationState.RIDER_AWAIT_LOCATION,
      context: { riderMode: "await_location" },
    });
    await sendText(phone, t(lang, "riderShareLocation"));
    return true;
  }

  return false;
}

export async function handleRiderAwaitLocation(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
): Promise<void> {
  const lang = getUserLanguage(user);
  const loc = locationFromMessage(msg);
  if (!loc) {
    await sendText(phone, t(lang, "riderNeedLocationPin"));
    return;
  }

  const profile = await prisma.riderProfile.findUnique({ where: { userId: user.id } });
  if (!profile || (profile.status !== RiderStatus.ACTIVE && profile.status !== RiderStatus.PROBATION)) {
    await resetSession(sessionId);
    await sendText(phone, t(lang, "riderNotApproved"));
    return;
  }

  await prisma.riderProfile.update({
    where: { userId: user.id },
    data: {
      isOnline: true,
      lastLat: loc.latitude,
      lastLng: loc.longitude,
      lastLocationAt: new Date(),
    },
  });
  await resetSession(sessionId);
  await sendText(phone, t(lang, "riderOnlineSet"));
}
