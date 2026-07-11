import { KycStatus, Prisma, TransactionStatus, TransactionType } from "@prisma/client";
import {
  dailySellMaxKobo,
  getBuyableTelco,
  maxSellKobo,
  minSellKobo,
  payoutKoboForFaceValue,
  shareToCollectionHint,
  type PayoutMethod,
} from "../constants/airtime-buy.js";
import { prisma } from "../db/client.js";
import { updateUserWallet } from "../db/session.js";
import { getPaymentProvider, resolvePaymentProviderId } from "./payments/index.js";
import { sendText, notifyAdmin } from "./whatsapp.js";
import { formatNaira, generateReference } from "../utils/helpers.js";
import { getUserLanguage, t } from "../i18n/index.js";

export interface AirtimeSellMetadata {
  productType: "airtime_to_cash";
  telcoId: string;
  telcoName: string;
  sellerPhone: string;
  faceValueKobo: number;
  payoutKobo: number;
  payoutMethod: PayoutMethod;
  collectionPhone: string;
  transferReference?: string;
}

export function isAirtimeSellMetadata(meta: unknown): meta is AirtimeSellMetadata {
  const m = meta as Record<string, unknown>;
  return m?.productType === "airtime_to_cash" && typeof m.faceValueKobo === "number";
}

export function buildAirtimeSellMetadata(params: {
  telcoId: string;
  telcoName: string;
  sellerPhone: string;
  faceValueKobo: number;
  payoutKobo: number;
  payoutMethod: PayoutMethod;
  collectionPhone: string;
}): AirtimeSellMetadata {
  return {
    productType: "airtime_to_cash",
    ...params,
  };
}

export async function getPendingSellCount(userId: string): Promise<number> {
  return prisma.transaction.count({
    where: {
      userId,
      type: TransactionType.AIRTIME_SELL,
      status: {
        in: [TransactionStatus.PENDING, TransactionStatus.AWAITING_VERIFICATION],
      },
    },
  });
}

export async function getDailySellTotalKobo(userId: string): Promise<number> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const agg = await prisma.transaction.aggregate({
    where: {
      userId,
      type: TransactionType.AIRTIME_SELL,
      status: TransactionStatus.COMPLETED,
      createdAt: { gte: start },
    },
    _sum: { amountKobo: true },
  });
  return agg._sum.amountKobo ?? 0;
}

export async function validateSellAmount(
  userId: string,
  faceValueKobo: number,
  telcoId: string
): Promise<string | null> {
  if (faceValueKobo < minSellKobo()) {
    return `minimum:${minSellKobo()}`;
  }
  if (faceValueKobo > maxSellKobo()) {
    return `maximum:${maxSellKobo()}`;
  }
  const telco = getBuyableTelco(telcoId);
  if (!telco) return "disabled";
  const payout = payoutKoboForFaceValue(faceValueKobo, telco.rateBps);
  const daily = await getDailySellTotalKobo(userId);
  if (daily + payout > dailySellMaxKobo()) {
    return `daily:${dailySellMaxKobo()}`;
  }
  const pending = await getPendingSellCount(userId);
  if (pending > 0) return "pending";
  return null;
}

export async function createAirtimeSellOrder(params: {
  userId: string;
  telcoId: string;
  sellerPhone: string;
  faceValueKobo: number;
  payoutMethod: PayoutMethod;
}): Promise<{ reference: string; metadata: AirtimeSellMetadata; payoutKobo: number }> {
  const telco = getBuyableTelco(params.telcoId);
  if (!telco) throw new Error("Telco not available for buyback");

  const payoutKobo = payoutKoboForFaceValue(params.faceValueKobo, telco.rateBps);
  const reference = generateReference("SELL");
  const metadata = buildAirtimeSellMetadata({
    telcoId: telco.id,
    telcoName: telco.name,
    sellerPhone: params.sellerPhone,
    faceValueKobo: params.faceValueKobo,
    payoutKobo,
    payoutMethod: params.payoutMethod,
    collectionPhone: telco.collectionPhone,
  });

  await prisma.transaction.create({
    data: {
      userId: params.userId,
      reference,
      type: TransactionType.AIRTIME_SELL,
      status: TransactionStatus.PENDING,
      amountKobo: payoutKobo,
      metadata: metadata as unknown as Prisma.InputJsonValue,
    },
  });

  return { reference, metadata, payoutKobo };
}

export async function markAirtimeSellSubmitted(reference: string): Promise<void> {
  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || tx.type !== TransactionType.AIRTIME_SELL) return;
  if (tx.status !== TransactionStatus.PENDING) return;

  const meta = tx.metadata as unknown as AirtimeSellMetadata;
  const user = await prisma.user.findUnique({ where: { id: tx.userId } });
  const lang = getUserLanguage(user ?? { language: "en" });

  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: TransactionStatus.AWAITING_VERIFICATION },
  });

  const faceNaira = meta.faceValueKobo / 100;
  const hint = shareToCollectionHint(meta.telcoId, meta.collectionPhone, faceNaira);

  await notifyAdmin(
    [
      "AIRTIME BUY — verify on collection SIM",
      `Ref: ${reference}`,
      `Network: ${meta.telcoName}`,
      `Expect *${formatNaira(meta.faceValueKobo)}* from ${meta.sellerPhone}`,
      `Pay seller: ${formatNaira(meta.payoutKobo)} via ${meta.payoutMethod}`,
      `Seller WhatsApp: ${user?.phone ?? meta.sellerPhone}`,
      "",
      hint,
      "",
      `When airtime received: confirm ${reference}`,
      `If not received: reject ${reference}`,
    ].join("\n")
  );

  await sendText(
    user!.phone,
    t(lang, "airtimeSellSubmitted", {
      telco: meta.telcoName,
      face: formatNaira(meta.faceValueKobo),
      payout: formatNaira(meta.payoutKobo),
      ref: reference,
    })
  );
}

async function creditWalletPayout(
  userId: string,
  phone: string,
  payoutKobo: number,
  reference: string,
  meta: AirtimeSellMetadata,
  options?: { notify?: boolean }
): Promise<void> {
  const notify = options?.notify !== false;
  const lang = getUserLanguage(await prisma.user.findUnique({ where: { id: userId } }) ?? {
    language: "en",
  });

  await updateUserWallet(userId, payoutKobo);
  await prisma.transaction.update({
    where: { reference },
    data: { status: TransactionStatus.COMPLETED },
  });

  if (notify) {
    await sendText(
      phone,
      t(lang, "airtimeSellPaidWallet", {
        payout: formatNaira(payoutKobo),
        face: formatNaira(meta.faceValueKobo),
        ref: reference,
      })
    );
  }
}

async function initiateBankPayout(
  userId: string,
  phone: string,
  reference: string,
  meta: AirtimeSellMetadata
): Promise<string> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.kycBankCode || !user.kycBankAccountNumber) {
    await creditWalletPayout(userId, phone, meta.payoutKobo, reference, meta);
    return `Bank details missing — credited wallet for ${reference}.`;
  }

  const recipientName = user.kycMaskedName?.replace(/\*/g, "X") ?? "iwulo User";
  const transferRef = `PAYOUT_${reference}`;
  const provider = getPaymentProvider();

  if (!provider.initiatePayout) {
    await creditWalletPayout(userId, phone, meta.payoutKobo, reference, meta);
    return `Payout provider unavailable — credited wallet for ${reference}.`;
  }

  await provider.initiatePayout({
    amountKobo: meta.payoutKobo,
    reference: transferRef,
    bankCode: user.kycBankCode,
    accountNumber: user.kycBankAccountNumber,
    accountName: recipientName.slice(0, 80),
    narration: "Airtime buyback",
  });

  await prisma.transaction.update({
    where: { reference },
    data: {
      status: TransactionStatus.PROCESSING,
      metadata: { ...meta, transferReference: transferRef } as unknown as Prisma.InputJsonValue,
    },
  });

  const lang = getUserLanguage(user);
  await sendText(
    phone,
    t(lang, "airtimeSellBankPending", {
      payout: formatNaira(meta.payoutKobo),
      bank: user.kycBankName ?? "your bank",
      ref: reference,
    })
  );

  return `Bank transfer initiated for ${reference} (${transferRef}) via ${resolvePaymentProviderId()}.`;
}

export async function confirmAirtimeSell(reference: string): Promise<string> {
  const tx = await prisma.transaction.findUnique({
    where: { reference },
    include: { user: true },
  });
  if (!tx || !isAirtimeSellMetadata(tx.metadata)) {
    return `Sell order not found: ${reference}`;
  }
  if (tx.status === TransactionStatus.COMPLETED) {
    return `Already completed: ${reference}`;
  }
  if (
    tx.status !== TransactionStatus.AWAITING_VERIFICATION &&
    tx.status !== TransactionStatus.PROCESSING
  ) {
    return `Order status is ${tx.status}, not awaiting verification.`;
  }

  const meta = tx.metadata as unknown as AirtimeSellMetadata;

  if (meta.payoutMethod === "bank") {
    return initiateBankPayout(tx.userId, tx.user.phone, reference, meta);
  }

  await creditWalletPayout(tx.userId, tx.user.phone, meta.payoutKobo, reference, meta);
  return `Confirmed ${reference} — wallet credited.`;
}

export async function rejectAirtimeSell(reference: string): Promise<string> {
  const tx = await prisma.transaction.findUnique({
    where: { reference },
    include: { user: true },
  });
  if (!tx || !isAirtimeSellMetadata(tx.metadata)) {
    return `Sell order not found: ${reference}`;
  }
  if (tx.status === TransactionStatus.COMPLETED) {
    return `Cannot reject completed order: ${reference}`;
  }

  const meta = tx.metadata as unknown as AirtimeSellMetadata;
  const lang = getUserLanguage(tx.user);

  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: TransactionStatus.FAILED },
  });

  await sendText(
    tx.user.phone,
    t(lang, "airtimeSellRejected", {
      face: formatNaira(meta.faceValueKobo),
      ref: reference,
    })
  );

  return `Rejected ${reference} — seller notified.`;
}

export async function handleTransferSuccess(transferReference: string): Promise<void> {
  const rows = await prisma.transaction.findMany({
    where: { type: TransactionType.AIRTIME_SELL, status: TransactionStatus.PROCESSING },
    include: { user: true },
  });
  const tx = rows.find(
    (row) => (row.metadata as unknown as AirtimeSellMetadata).transferReference === transferReference
  );
  if (!tx || !isAirtimeSellMetadata(tx.metadata)) return;
  await completeBankTransfer(tx.reference, tx.user.phone, tx.metadata);
}

async function completeBankTransfer(
  reference: string,
  phone: string,
  meta: AirtimeSellMetadata
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { phone } });
  const lang = getUserLanguage(user ?? { language: "en" });

  await prisma.transaction.update({
    where: { reference },
    data: { status: TransactionStatus.COMPLETED },
  });

  await sendText(
    phone,
    t(lang, "airtimeSellPaidBank", {
      payout: formatNaira(meta.payoutKobo),
      face: formatNaira(meta.faceValueKobo),
      ref: reference,
    })
  );
}

export async function handleTransferFailed(transferReference: string): Promise<void> {
  const rows = await prisma.transaction.findMany({
    where: { type: TransactionType.AIRTIME_SELL, status: TransactionStatus.PROCESSING },
    include: { user: true },
  });
  const tx = rows.find(
    (row) => (row.metadata as unknown as AirtimeSellMetadata).transferReference === transferReference
  );
  if (!tx || !isAirtimeSellMetadata(tx.metadata)) return;

  const meta = tx.metadata as unknown as AirtimeSellMetadata;
  await creditWalletPayout(tx.userId, tx.user.phone, meta.payoutKobo, tx.reference, meta, {
    notify: false,
  });
  await sendText(
    tx.user.phone,
    t(getUserLanguage(tx.user), "airtimeSellBankFailedWallet", {
      payout: formatNaira(meta.payoutKobo),
      ref: tx.reference,
    })
  );
}

export async function handleDisbursementSuccess(transferReference: string): Promise<void> {
  return handleTransferSuccess(transferReference);
}

export async function handleDisbursementFailed(transferReference: string): Promise<void> {
  return handleTransferFailed(transferReference);
}

export function canSellAirtime(user: { kycStatus: KycStatus }): boolean {
  return user.kycStatus === KycStatus.BANK_VERIFIED;
}
