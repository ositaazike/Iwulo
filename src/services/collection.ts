import { TransactionStatus, TransactionType, type User, type Prisma } from "@prisma/client";
import { collectionQrUrl } from "../config/app.js";
import { prisma } from "../db/client.js";
import { updateUserWallet } from "../db/session.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { sendText } from "./whatsapp.js";
import {
  initializePaymentLink,
  initializeVisaQrCharge,
} from "./paystack.js";
import { formatNaira, generateReference } from "../utils/helpers.js";
import {
  canFundWallet,
  wouldExceedWalletLimit,
} from "./kyc.js";
import { getWalletLimitKobo } from "../constants/kyc.js";

export const COLLECTION_EXPIRY_MS = 30 * 60 * 1000;
export const COLLECTION_MIN_KOBO = 10_000;

export interface CollectionMetadata {
  note?: string;
  qrImageUrl?: string;
  checkoutUrl?: string;
  paymentChannel: "visa_qr" | "checkout_link";
  expiresAt: string;
}

export interface CollectionInvoiceResult {
  reference: string;
  amountKobo: number;
  qrImageUrl: string;
  checkoutUrl?: string;
  paymentChannel: "visa_qr" | "checkout_link";
  expiresAt: Date;
}

function payerEmail(reference: string): string {
  return `payer+${reference.toLowerCase()}@getpower.app`;
}

function paystackMetadata(seller: User): Record<string, unknown> {
  return {
    type: "collection",
    merchant_phone: seller.phone,
    merchant_user_id: seller.id,
  };
}

export function isCollectionExpired(metadata: CollectionMetadata): boolean {
  return Date.now() > new Date(metadata.expiresAt).getTime();
}

export async function createCollectionInvoice(
  seller: User,
  amountKobo: number,
  note?: string
): Promise<CollectionInvoiceResult> {
  if (amountKobo < COLLECTION_MIN_KOBO) {
    throw new Error("COLLECTION_MIN_AMOUNT");
  }
  if (!canFundWallet(seller)) {
    throw new Error("KYC_REQUIRED");
  }

  const reference = generateReference("GP");
  const expiresAt = new Date(Date.now() + COLLECTION_EXPIRY_MS);
  const metadata = paystackMetadata(seller);
  const payer = payerEmail(reference);

  let paymentChannel: CollectionMetadata["paymentChannel"] = "visa_qr";
  let qrImageUrl: string | undefined;
  let checkoutUrl: string | undefined;

  try {
    const qr = await initializeVisaQrCharge({
      email: payer,
      amountKobo,
      reference,
      metadata,
    });
    if (qr.url) {
      qrImageUrl = qr.url;
    } else {
      throw new Error("Visa QR URL missing");
    }
  } catch (err) {
    console.warn("Visa QR charge failed, falling back to checkout link:", err);
    paymentChannel = "checkout_link";
    const init = await initializePaymentLink({
      email: payer,
      amountKobo,
      reference,
      metadata,
    });
    checkoutUrl = init.authorization_url;
    qrImageUrl = collectionQrUrl(reference);
  }

  const txMetadata: CollectionMetadata = {
    note,
    qrImageUrl,
    checkoutUrl,
    paymentChannel,
    expiresAt: expiresAt.toISOString(),
  };

  await prisma.transaction.create({
    data: {
      userId: seller.id,
      reference,
      type: TransactionType.COLLECTION,
      status: TransactionStatus.AWAITING_PAYMENT,
      amountKobo,
      metadata: txMetadata as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    reference,
    amountKobo,
    qrImageUrl,
    checkoutUrl,
    paymentChannel,
    expiresAt,
  };
}

export async function completeCollection(
  reference: string,
  amountKobo: number
): Promise<void> {
  const tx = await prisma.transaction.findUnique({
    where: { reference },
    include: { user: true },
  });

  if (!tx || tx.type !== TransactionType.COLLECTION) return;
  if (tx.status === TransactionStatus.COMPLETED) return;

  const meta = tx.metadata as unknown as CollectionMetadata;
  if (isCollectionExpired(meta)) {
    await prisma.transaction.update({
      where: { id: tx.id },
      data: { status: TransactionStatus.FAILED },
    });
    const lang = getUserLanguage(tx.user);
    await sendText(tx.user.phone, t(lang, "collectionExpired", { ref: reference }));
    return;
  }

  const seller = tx.user;
  const lang = getUserLanguage(seller);

  if (!canFundWallet(seller)) {
    await sendText(seller.phone, t(lang, "kycRequiredForWallet"));
    return;
  }

  if (wouldExceedWalletLimit(seller, amountKobo)) {
    await sendText(
      seller.phone,
      t(lang, "kycWalletLimitReached", {
        limit: formatNaira(getWalletLimitKobo(seller.kycStatus)),
      })
    );
    return;
  }

  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: TransactionStatus.COMPLETED },
  });

  const newBalance = await updateUserWallet(seller.id, amountKobo);

  await sendText(
    seller.phone,
    t(lang, "collectionPaid", {
      amount: formatNaira(amountKobo),
      balance: formatNaira(newBalance),
      ref: reference,
    })
  );
}

export async function cancelCollectionInvoice(
  sellerId: string,
  reference: string
): Promise<boolean> {
  const tx = await prisma.transaction.findFirst({
    where: {
      reference,
      userId: sellerId,
      type: TransactionType.COLLECTION,
      status: TransactionStatus.AWAITING_PAYMENT,
    },
  });
  if (!tx) return false;

  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: TransactionStatus.FAILED },
  });
  return true;
}
