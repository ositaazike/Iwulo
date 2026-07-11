import type { InboundMessage } from "../services/whatsapp.js";
import { RiderStatus } from "@prisma/client";
import { isAdminPhone } from "../constants/airtime-buy.js";
import {
  confirmAirtimeSell,
  rejectAirtimeSell,
} from "../services/airtime-buy.js";
import { prisma } from "../db/client.js";
import { simulateKycForTesting } from "../services/kyc.js";
import { sendText } from "../services/whatsapp.js";

function normalizeRef(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.startsWith("SELL_")) return trimmed;
  return `SELL_${trimmed}`;
}

/** Returns true if the message was handled as an admin command. */
export async function handleAdminCommand(msg: InboundMessage): Promise<boolean> {
  if (!isAdminPhone(msg.from) || msg.type !== "text" || !msg.text?.trim()) {
    return false;
  }

  const text = msg.text.trim();
  const lower = text.toLowerCase();

  const confirmMatch = lower.match(/^confirm\s+(?:sell[_\s]*)?(.+)$/i);
  if (confirmMatch) {
    const ref = normalizeRef(confirmMatch[1]!);
    const result = await confirmAirtimeSell(ref);
    await sendText(msg.from, result);
    return true;
  }

  const rejectMatch = lower.match(/^reject\s+(?:sell[_\s]*)?(.+)$/i);
  if (rejectMatch) {
    const ref = normalizeRef(rejectMatch[1]!);
    const result = await rejectAirtimeSell(ref);
    await sendText(msg.from, result);
    return true;
  }

  if (lower === "help admin" || lower === "admin help") {
    await sendText(
      msg.from,
      [
        "iwulo admin commands:",
        "confirm SELL_xxx — pay seller after airtime received",
        "reject SELL_xxx — cancel sell order",
        "approve rider PHONE — approve rider for proximity dispatch",
        "probation rider PHONE — approve rider with ₦5,000 cap",
        "suspend rider PHONE — stop rider dispatch",
        "simulate kyc — mark your number as verified (testing)",
        "simulate kyc PHONE — verify another number",
      ].join("\n")
    );
    return true;
  }

  const riderActionMatch = lower.match(/^(approve|probation|suspend)\s+rider\s+(\d+)$/i);
  if (riderActionMatch) {
    const action = riderActionMatch[1]!;
    const phone = riderActionMatch[2]!;
    const user = await prisma.user.findUnique({ where: { phone } });
    if (!user) {
      await sendText(msg.from, `No user found for ${phone}. Ask rider to message *rider apply* first.`);
      return true;
    }

    const status =
      action === "suspend"
        ? RiderStatus.SUSPENDED
        : action === "probation"
          ? RiderStatus.PROBATION
          : RiderStatus.ACTIVE;
    const maxJobValueKobo = action === "probation" ? 500_000 : null;

    await prisma.riderProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        status,
        maxJobValueKobo,
      },
      update: {
        status,
        isOnline: action === "suspend" ? false : undefined,
        maxJobValueKobo,
      },
    });
    await sendText(msg.from, `Rider ${phone} set to *${status}*.`);
    return true;
  }

  const simulateKycMatch = lower.match(/^simulate\s+kyc(?:\s+(\d+))?$/i);
  if (simulateKycMatch) {
    const target = simulateKycMatch[1] ?? msg.from;
    try {
      const user = await simulateKycForTesting(target);
      await sendText(
        msg.from,
        `KYC simulated for *${user.phone}*\nStatus: ${user.kycStatus}\n\nTry *Collect payment* or *invoice 5000*.`
      );
    } catch (err) {
      await sendText(
        msg.from,
        err instanceof Error ? err.message : "simulate kyc failed"
      );
    }
    return true;
  }

  return false;
}
