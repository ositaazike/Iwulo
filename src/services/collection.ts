import { TransactionStatus, TransactionType, type User, type Prisma } from "@prisma/client";
import { brandEmail } from "../config/brand.js";
import { collectionQrUrl } from "../config/app.js";
import { prisma } from "../db/client.js";
import { updateUserWallet } from "../db/session.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { sendText } from "./whatsapp.js";
import { getPaymentProvider } from "./payments/index.js";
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
  const provider = getPaymentProvider();
  const init = await provider.initializePaymentLink({
    email: payerEmail(reference),
    amountKobo,
    reference,
    metadata,
    customerName: seller.displayName ?? seller.kycFirstName ?? "iwulo Customer",
  });
  const checkoutUrl = init.checkoutUrl;
  const txMetadata: CollectionMetadata = {
    note,
    qrImageUrl: collectionQrUrl(reference),
    checkoutUrl,
    paymentChannel: "checkout_link",
    expiresAt: expiresAt.toISOString(),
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
  const provider = getPaymentProvider();

  // Monnify: checkout-URL QR only. Paystack: native Visa QR when available.
  if (provider.supportsVisaQr() && provider.initializeVisaQrCharge) {
    const reference = generateReference("IW");
    try {
      const qr = await provider.initializeVisaQrCharge({
        email: payerEmail(reference),
        amountKobo,
        reference,
        metadata,
      });
      if (qr.url) {
        const txMetadata: CollectionMetadata = {
          note,
          qrImageUrl: qr.url,
          paymentChannel: "visa_qr",
          expiresAt: expiresAt.toISOString(),
          ...persistedMetadata,
        };
        await persistCollectionTx(seller, reference, amountKobo, txMetadata);
        return {
          reference,
          amountKobo,
          qrImageUrl: qr.url,
          paymentChannel: "visa_qr",
          expiresAt,
        };
      }
    } catch (err) {
      console.warn("Visa QR charge failed, falling back to checkout link:", err);
    }
  }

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

  const merchantCreditKobo =
    typeof meta.merchantCreditKobo === "number" && meta.merchantCreditKobo >= 0
      ? meta.merchantCreditKobo
      : amountKobo;

  if (wouldExceedWalletLimit(seller, merchantCreditKobo)) {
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

  const newBalance = await updateUserWallet(seller.id, merchantCreditKobo);

  try {
    const { completeCircleContributionFromCollection } = await import("./circles.js");
    await completeCircleContributionFromCollection(reference);
  } catch (err) {
    console.error("Circle contribution reconciliation failed:", err);
  }

  try {
    const { reconcileBusinessCollectionPayment } = await import("./business-collections.js");
    await reconcileBusinessCollectionPayment(reference);
  } catch (err) {
    console.error("Business collection reconciliation failed:", err);
  }

  if (meta.source !== "business_collection") {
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
