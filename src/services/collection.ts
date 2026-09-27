import { TransactionStatus, TransactionType, type User, type Prisma } from "@prisma/client";
import { brandEmail } from "../config/brand.js";
import { collectionQrUrl } from "../config/app.js";
import { prisma } from "../db/client.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { sendText } from "./whatsapp.js";
import { initializeRoutedCheckout, type PaymentProviderId } from "./payments/index.js";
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
  source?: string;
  circleId?: string;
  circleMemberId?: string;
  businessCollectionCampaignId?: string;
  businessCollectionPaymentId?: string;
  merchantCreditKobo?: number;
  platformFeeKobo?: number;
  paymentProvider?: PaymentProviderId;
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
  return brandEmail(`payer+${reference.toLowerCase()}`);
}

function collectionMetadata(seller: User, source?: string): Record<string, unknown> {
  return {
    type: "collection",
    merchant_phone: seller.phone,
    merchant_user_id: seller.id,
    ...(source ? { source } : {}),
  };
}

export function isCollectionExpired(metadata: CollectionMetadata): boolean {
  return Date.now() > new Date(metadata.expiresAt).getTime();
}

async function persistCollectionTx(
  seller: User,
  reference: string,
  amountKobo: number,
  meta: CollectionMetadata
): Promise<void> {
  await prisma.transaction.create({
    data: {
      userId: seller.id,
      reference,
      type: TransactionType.COLLECTION,
      status: TransactionStatus.AWAITING_PAYMENT,
      amountKobo,
      metadata: meta as unknown as Prisma.InputJsonValue,
    },
  });
}

async function createCheckoutInvoice(
  seller: User,
  amountKobo: number,
  note: string | undefined,
  expiresAt: Date,
  metadata: Record<string, unknown>,
  persistedMetadata?: Partial<CollectionMetadata>
): Promise<CollectionInvoiceResult> {
  const reference = generateReference("IW");
  const init = await initializeRoutedCheckout({
    reference,
    useCase: "collection",
    email: payerEmail(reference),
    amountKobo,
    metadata,
    customerName: seller.displayName ?? seller.kycFirstName ?? "Iwulo Customer",
  });
  const checkoutUrl = init.checkoutUrl;
  const txMetadata: CollectionMetadata = {
    note,
    qrImageUrl: collectionQrUrl(reference),
    checkoutUrl,
    paymentChannel: "checkout_link",
    expiresAt: expiresAt.toISOString(),
    paymentProvider: init.providerId,
    ...persistedMetadata,
  };
  await persistCollectionTx(seller, reference, amountKobo, txMetadata);

  return {
    reference,
    amountKobo,
    qrImageUrl: collectionQrUrl(reference),
    checkoutUrl,
    paymentChannel: "checkout_link",
    expiresAt,
  };
}

export async function createCollectionInvoice(
  seller: User,
  amountKobo: number,
  note?: string,
  options?: {
    source?: string;
    extraMetadata?: Record<string, string>;
    persistedMetadata?: Partial<CollectionMetadata>;
  }
): Promise<CollectionInvoiceResult> {
  if (amountKobo < COLLECTION_MIN_KOBO) {
    throw new Error("COLLECTION_MIN_AMOUNT");
  }
  if (!canFundWallet(seller)) {
    throw new Error("KYC_REQUIRED");
  }

  const plannedMerchantCreditKobo =
    typeof options?.persistedMetadata?.merchantCreditKobo === "number"
      ? options.persistedMetadata.merchantCreditKobo
      : amountKobo;

  if (wouldExceedWalletLimit(seller, plannedMerchantCreditKobo)) {
    throw new Error("COLLECTION_WALLET_LIMIT");
  }

  const expiresAt = new Date(Date.now() + COLLECTION_EXPIRY_MS);
  const source = options?.source ?? (note === "merchant_pos" ? "merchant_pos" : undefined);
  const metadata = {
    ...collectionMetadata(seller, source),
    ...(options?.extraMetadata ?? {}),
  };
  const persistedMetadata: Partial<CollectionMetadata> = {
    ...(source ? { source } : {}),
    ...(options?.persistedMetadata ?? {}),
  };
  return createCheckoutInvoice(
    seller,
    amountKobo,
    note,
    expiresAt,
    metadata,
    persistedMetadata
  );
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
  if (tx.amountKobo !== amountKobo) {
    throw new Error("COLLECTION_AMOUNT_MISMATCH");
  }

  const meta = tx.metadata as unknown as CollectionMetadata;
  const seller = tx.user;
  const lang = getUserLanguage(seller);
  const merchantCreditKobo =
    typeof meta.merchantCreditKobo === "number" && meta.merchantCreditKobo >= 0
      ? meta.merchantCreditKobo
      : amountKobo;

  let creditedNow = false;
  let newBalance = seller.walletBalanceKobo;

  if (tx.status !== TransactionStatus.COMPLETED) {
    if (isCollectionExpired(meta)) {
      await prisma.transaction.updateMany({
        where: {
          id: tx.id,
          status: { not: TransactionStatus.COMPLETED },
        },
        data: { status: TransactionStatus.FAILED },
      });
      await sendText(seller.phone, t(lang, "collectionExpired", { ref: reference }));
      return;
    }

    if (!canFundWallet(seller)) {
      await sendText(seller.phone, t(lang, "kycRequiredForWallet"));
      return;
    }

    if (wouldExceedWalletLimit(seller, merchantCreditKobo)) {
      await sendText(
        seller.phone,
        t(lang, "kycWalletLimitReached", {
          limit: formatNaira(getWalletLimitKobo(seller.kycStatus)),
        })
      );
      return;
    }

    const credit = await prisma.$transaction(async (db) => {
      const claimed = await db.transaction.updateMany({
        where: {
          id: tx.id,
          amountKobo,
          status: { not: TransactionStatus.COMPLETED },
        },
        data: { status: TransactionStatus.COMPLETED },
      });

      if (claimed.count !== 1) {
        const current = await db.user.findUniqueOrThrow({
          where: { id: seller.id },
          select: { walletBalanceKobo: true },
        });
        return { credited: false, balance: current.walletBalanceKobo };
      }

      const updated = await db.user.update({
        where: { id: seller.id },
        data: { walletBalanceKobo: { increment: merchantCreditKobo } },
        select: { walletBalanceKobo: true },
      });
      return { credited: true, balance: updated.walletBalanceKobo };
    });

    creditedNow = credit.credited;
    newBalance = credit.balance;
  }

  // These ledgers are idempotent. Running them even after a retry repairs a
  // crash that happened after the atomic wallet credit but before reconciliation.
  try {
    const { completeCircleContributionFromCollection } = await import("./circles.js");
    await completeCircleContributionFromCollection(reference);
  } catch (err) {
    console.error("Circle contribution reconciliation failed:", err);
    throw err;
  }

  try {
    const { reconcileBusinessCollectionPayment } = await import("./business-collections.js");
    await reconcileBusinessCollectionPayment(reference);
  } catch (err) {
    console.error("Business collection reconciliation failed:", err);
    throw err;
  }

  if (creditedNow && meta.source !== "business_collection") {
    await sendText(
      seller.phone,
      t(lang, "collectionPaid", {
        amount: formatNaira(merchantCreditKobo),
        balance: formatNaira(newBalance),
        ref: reference,
      })
    );
  }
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
