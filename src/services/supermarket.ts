import crypto from "node:crypto";
import {
  SupermarketOrderStatus,
  TransactionStatus,
  TransactionType,
  type Transaction,
} from "@prisma/client";
import { getPickupBaseUrl, isSupermarketDemoMode } from "../config/env.js";
import { prisma } from "../db/client.js";
import { sendImage, sendText } from "./whatsapp.js";
import {
  clearCart,
  decrementStockForLines,
  getCartLines,
  type CartLine,
} from "./supermarket-inventory.js";
import { formatNaira } from "../utils/helpers.js";

const PICKUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface SupermarketLineItem {
  productId: string;
  name: string;
  unit: string;
  quantity: number;
  priceKobo: number;
  floor: string;
  image: string;
}

export interface SupermarketMetadata {
  productType: "supermarket";
  pickupCode?: string;
  items: SupermarketLineItem[];
}

function generatePickupCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += PICKUP_ALPHABET[crypto.randomInt(0, PICKUP_ALPHABET.length)];
  }
  return code;
}

async function uniquePickupCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generatePickupCode();
    const existing = await prisma.supermarketOrder.findUnique({
      where: { pickupCode: code },
    });
    if (!existing) return code;
  }
  throw new Error("Failed to generate pickup code");
}

export function cartLinesToMetadata(lines: CartLine[]): SupermarketMetadata {
  return {
    productType: "supermarket",
    items: lines.map((l) => ({
      productId: l.productId,
      name: l.name,
      unit: l.unit,
      quantity: l.quantity,
      priceKobo: l.priceKobo,
      floor: l.floor,
      image: l.image,
    })),
  };
}

export async function createSupermarketTransaction(params: {
  userId: string;
  reference: string;
  amountKobo: number;
  vtpassRequestId: string;
  status: TransactionStatus;
}): Promise<Transaction> {
  const lines = await getCartLines(params.userId);
  const metadata = cartLinesToMetadata(lines);
  const pickupCode = await uniquePickupCode();

  const tx = await prisma.transaction.create({
    data: {
      userId: params.userId,
      reference: params.reference,
      type: TransactionType.SUPERMARKET,
      status: params.status,
      amountKobo: params.amountKobo,
      vtpassRequestId: params.vtpassRequestId,
      metadata: metadata as object,
    },
  });

  await prisma.supermarketOrder.create({
    data: {
      pickupCode,
      status: SupermarketOrderStatus.PENDING_PAYMENT,
      transactionId: tx.id,
      items: metadata.items as object,
    },
  });

  return tx;
}

export function pickupPageUrl(code: string): string {
  const base = getPickupBaseUrl();
  return `${base}/pickup/${code}`;
}

export function pickupQrImageUrl(code: string): string {
  const base = getPickupBaseUrl();
  return `${base}/pickup/${code}/qr.png`;
}

export async function generatePickupQrPng(code: string): Promise<Buffer> {
  const QRCode = await import("qrcode");
  return QRCode.toBuffer(pickupPageUrl(code), { type: "png", margin: 2, width: 512 });
}

export async function finalizePaidSupermarketOrder(
  reference: string,
  phone: string
): Promise<void> {
  const tx = await prisma.transaction.findUnique({
    where: { reference },
    include: { supermarketOrder: true, user: true },
  });
  if (!tx || tx.type !== TransactionType.SUPERMARKET) return;
  if (!tx.supermarketOrder) return;
  if (
    tx.status === TransactionStatus.COMPLETED ||
    tx.supermarketOrder.status === SupermarketOrderStatus.PICKED_UP
  ) {
    return;
  }

  const metadata = tx.metadata as unknown as SupermarketMetadata;
  const items = metadata.items ?? [];

  await decrementStockForLines(
    items.map((i) => ({ productId: i.productId, quantity: i.quantity }))
  );
  await clearCart(tx.userId);

  const pickupCode = tx.supermarketOrder.pickupCode;
  await prisma.supermarketOrder.update({
    where: { id: tx.supermarketOrder.id },
    data: { status: SupermarketOrderStatus.PAID },
  });

  await prisma.transaction.update({
    where: { id: tx.id },
    data: {
      status: TransactionStatus.COMPLETED,
      metadata: { ...metadata, pickupCode } as object,
    },
  });

  const pickupUrl = pickupPageUrl(pickupCode);
  const qrUrl = pickupQrImageUrl(pickupCode);
  const total = formatNaira(tx.amountKobo);

  await sendText(
    phone,
    `✅ Payment received!\n\n🆔 Pickup code: *${pickupCode}*\n💰 Total: ${total}\n\n📱 Show this QR at the counter:\n${pickupUrl}`
  );

  try {
    await sendImage(phone, qrUrl, `Pickup ${pickupCode}`);
  } catch (err) {
    console.error("Pickup QR image send failed:", err);
  }
}

export async function processSupermarketPayment(reference: string, phone: string) {
  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || tx.type !== TransactionType.SUPERMARKET) return;

  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: TransactionStatus.PAID },
  });

  await finalizePaidSupermarketOrder(reference, phone);
}

export async function markOrderPickedUp(
  pickupCode: string,
  phone: string
): Promise<{ ok: boolean; error?: string }> {
  const order = await prisma.supermarketOrder.findUnique({
    where: { pickupCode },
    include: { transaction: { include: { user: true } } },
  });
  if (!order) return { ok: false, error: "NOT_FOUND" };
  if (order.status === SupermarketOrderStatus.PICKED_UP) {
    return { ok: true };
  }
  if (order.status !== SupermarketOrderStatus.PAID) {
    return { ok: false, error: "NOT_PAID" };
  }

  await prisma.supermarketOrder.update({
    where: { id: order.id },
    data: { status: SupermarketOrderStatus.PICKED_UP, pickedUpAt: new Date() },
  });

  await sendText(
    order.transaction.user.phone,
    `✅ Your order *${pickupCode}* has been picked up. Thank you for shopping with iwulo!`
  );

  if (phone && phone !== order.transaction.user.phone) {
    await sendText(phone, `Order ${pickupCode} marked as picked up.`);
  }

  return { ok: true };
}

export function demoPaymentUrl(reference: string): string {
  return `${getPickupBaseUrl()}/pay/demo/${reference}`;
}

export function isDemoPaymentAvailable(): boolean {
  return isSupermarketDemoMode();
}
