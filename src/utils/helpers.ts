import { phoneToBrandEmail } from "../config/brand.js";
import { prisma } from "../db/client.js";

export async function isWebhookProcessed(
  externalId: string,
  source: string
): Promise<boolean> {
  const existing = await prisma.processedWebhook.findUnique({
    where: { externalId },
  });
  return existing !== null;
}

export async function markWebhookProcessed(
  externalId: string,
  source: string
): Promise<boolean> {
  try {
    await prisma.processedWebhook.create({
      data: { externalId, source },
    });
    return true;
  } catch {
    return false;
  }
}

export function generateReference(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${ts}_${rand}`.toUpperCase();
}

export function generateVtpassRequestId(): string {
  const date = new Date();
  const pad = (n: number, len = 2) => n.toString().padStart(len, "0");
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    pad(date.getHours()),
    pad(date.getMinutes()),
  ].join("");
  const suffix = Math.random().toString(36).slice(2, 10);
  return `${stamp}${suffix}`;
}

export function formatNaira(kobo: number): string {
  const naira = kobo / 100;
  return `₦${naira.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function parseAmountToKobo(input: string): number | null {
  const cleaned = input.replace(/[₦,\s]/g, "");
  const amount = parseFloat(cleaned);
  if (isNaN(amount) || amount < 100) return null;
  return Math.round(amount * 100);
}

export function phoneToEmail(phone: string): string {
  return phoneToBrandEmail(phone);
}
