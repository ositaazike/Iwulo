import type { InboundMessage } from "../services/whatsapp.js";
import { isAdminPhone } from "../constants/airtime-buy.js";
import {
  confirmAirtimeSell,
  rejectAirtimeSell,
} from "../services/airtime-buy.js";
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
        "GetPower admin commands:",
        "confirm SELL_xxx — pay seller after airtime received",
        "reject SELL_xxx — cancel sell order",
        "simulate kyc — mark your number as verified (testing)",
        "simulate kyc PHONE — verify another number",
      ].join("\n")
    );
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
