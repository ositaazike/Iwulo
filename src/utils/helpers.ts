import crypto from "node:crypto";
import { Prisma, WebhookProcessingStatus } from "@prisma/client";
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

export async function claimWebhook(
  externalId: string,
  source: string,
  staleAfterMs = 5 * 60 * 1000
): Promise<boolean> {
  try {
    await prisma.processedWebhook.create({
      data: {
        externalId,
        source,
        status: WebhookProcessingStatus.PROCESSING,
      },
    });
    return true;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      throw error;
    }
  }

  const existing = await prisma.processedWebhook.findUnique({
    where: { externalId },
  });
  if (!existing || existing.status === WebhookProcessingStatus.COMPLETED) return false;

  const stale = Date.now() - existing.updatedAt.getTime() > staleAfterMs;
  if (existing.status === WebhookProcessingStatus.PROCESSING && !stale) return false;

  const reclaimed = await prisma.processedWebhook.updateMany({
    where: {
      externalId,
      status: existing.status,
      updatedAt: existing.updatedAt,
    },
    data: {
      status: WebhookProcessingStatus.PROCESSING,
      lastError: null,
    },
  });
  return reclaimed.count === 1;
}

export async function completeWebhook(externalId: string): Promise<void> {
  await prisma.processedWebhook.update({
    where: { externalId },
    data: { status: WebhookProcessingStatus.COMPLETED, lastError: null },
  });
}

export async function failWebhook(externalId: string, error: unknown): Promise<void> {
  const message = (error instanceof Error ? error.message : String(error))
    .replace(/\s+/g, " ")
    .slice(0, 200);
  await prisma.processedWebhook.update({
    where: { externalId },
    data: { status: WebhookProcessingStatus.FAILED, lastError: message },
  });
}

export function generateReference(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = crypto.randomBytes(8).toString("hex");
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
  const suffix = crypto.randomBytes(6).toString("hex");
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
