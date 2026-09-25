import crypto from "node:crypto";
import {
  AccountType,
  BusinessCollectionAmountMode,
  BusinessCollectionFrequency,
  BusinessCollectionKind,
  BusinessCollectionPaymentStatus,
  TransactionStatus,
  type User,
} from "@prisma/client";
import { businessCollectionUrl } from "../config/app.js";
import {
  getCollectPlatformFeeConfig,
  isCollectCampaignPaymentsEnabled,
} from "../config/env.js";
import { prisma } from "../db/client.js";
import { formatNaira } from "../utils/helpers.js";
import {
  createCollectionInvoice,
  type CollectionInvoiceResult,
} from "./collection.js";
import { canFundWallet } from "./kyc.js";
import { sendText } from "./whatsapp.js";

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function makeCode(length = 7): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

async function uniquePublicCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const publicCode = makeCode();
    const exists = await prisma.businessCollectionCampaign.findUnique({
      where: { publicCode },
      select: { id: true },
    });
    if (!exists) return publicCode;
  }
  throw new Error("COLLECTION_CODE_GENERATION_FAILED");
}

function lagosMonthKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}`;
}

export function businessCollectionCycleKey(
  frequency: BusinessCollectionFrequency,
  now = new Date()
): string {
  return frequency === BusinessCollectionFrequency.MONTHLY
    ? lagosMonthKey(now)
    : "one-off";
}

export function businessCollectionKindLabel(
  kind: BusinessCollectionKind
): string {
  switch (kind) {
    case BusinessCollectionKind.ESTATE:
      return "Estate / residents";
    case BusinessCollectionKind.CHURCH:
      return "Church / ministry";
    case BusinessCollectionKind.SCHOOL:
      return "School / education";
    case BusinessCollectionKind.ASSOCIATION:
      return "Association / cooperative";
    case BusinessCollectionKind.BUSINESS:
      return "Business / invoice";
    case BusinessCollectionKind.EVENT:
      return "Event / project";
    default:
      return "Other";
  }
}

export function businessCollectionFrequencyLabel(
  frequency: BusinessCollectionFrequency
): string {
  return frequency === BusinessCollectionFrequency.MONTHLY
    ? "Monthly"
    : "One-off";
}

export function businessCollectionFeeKobo(baseAmountKobo: number): number {
  const { bps, flatKobo } = getCollectPlatformFeeConfig();
  if (baseAmountKobo <= 0) return 0;
  return Math.max(0, Math.floor((baseAmountKobo * bps) / 10_000) + flatKobo);
}

export async function createBusinessCollectionCampaign(params: {
  owner: User;
  name: string;
  description?: string;
  kind: BusinessCollectionKind;
  frequency: BusinessCollectionFrequency;
  amountMode: BusinessCollectionAmountMode;
  fixedAmountKobo?: number;
  targetAmountKobo?: number;
}) {
  if (params.owner.accountType !== AccountType.BUSINESS) {
    throw new Error("BUSINESS_ACCOUNT_REQUIRED");
  }
  if (!params.name.trim()) throw new Error("COLLECTION_NAME_REQUIRED");
  if (
    params.amountMode === BusinessCollectionAmountMode.FIXED &&
    (!params.fixedAmountKobo || params.fixedAmountKobo < 10_000)
  ) {
    throw new Error("COLLECTION_FIXED_AMOUNT_REQUIRED");
  }
  if (params.targetAmountKobo && params.targetAmountKobo < 10_000) {
    throw new Error("COLLECTION_TARGET_INVALID");
  }

  const publicCode = await uniquePublicCode();
  return prisma.businessCollectionCampaign.create({
    data: {
      ownerId: params.owner.id,
      publicCode,
      name: params.name.trim().slice(0, 100),
      description: params.description?.trim().slice(0, 240) || null,
      kind: params.kind,
      frequency: params.frequency,
      amountMode: params.amountMode,
      fixedAmountKobo:
        params.amountMode === BusinessCollectionAmountMode.FIXED
          ? params.fixedAmountKobo
          : null,
      targetAmountKobo: params.targetAmountKobo ?? null,
    },
  });
}

export async function listBusinessCollections(ownerId: string) {
  return prisma.businessCollectionCampaign.findMany({
    where: { ownerId, active: true },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
}

export async function getOwnedBusinessCollection(
  ownerId: string,
  campaignId: string
) {
  return prisma.businessCollectionCampaign.findFirst({
    where: { id: campaignId, ownerId },
    include: { owner: true },
  });
}

export async function getPublicBusinessCollection(rawCode: string) {
  const publicCode = rawCode.trim().toUpperCase();
  return prisma.businessCollectionCampaign.findUnique({
    where: { publicCode },
    include: { owner: true },
  });
}

export async function getBusinessCollectionSummary(
  ownerId: string,
  campaignId: string,
  now = new Date()
) {
  const campaign = await getOwnedBusinessCollection(ownerId, campaignId);
  if (!campaign) throw new Error("COLLECTION_NOT_FOUND");

  const cycleKey = businessCollectionCycleKey(campaign.frequency, now);
  const payments = await prisma.businessCollectionPayment.findMany({
    where: { campaignId, cycleKey },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const paid = payments.filter(
    (payment) => payment.status === BusinessCollectionPaymentStatus.PAID
  );

  const collectedKobo = paid.reduce(
    (sum, payment) => sum + payment.baseAmountKobo,
    0
  );
  const grossProcessedKobo = paid.reduce(
    (sum, payment) => sum + payment.grossAmountKobo,
    0
  );
  const platformFeeKobo = paid.reduce(
    (sum, payment) => sum + payment.platformFeeKobo,
    0
  );
  const outstandingKobo = campaign.targetAmountKobo
    ? Math.max(0, campaign.targetAmountKobo - collectedKobo)
    : null;

  return {
    campaign,
    cycleKey,
    paidCount: paid.length,
    pendingCount: payments.filter(
      (payment) => payment.status === BusinessCollectionPaymentStatus.PENDING
    ).length,
    collectedKobo,
    grossProcessedKobo,
    platformFeeKobo,
    outstandingKobo,
    recentPaid: paid.slice(0, 5),
    publicUrl: businessCollectionUrl(campaign.publicCode),
  };
}

function invoiceFromExisting(
  tx: {
    reference: string;
    amountKobo: number;
    status: TransactionStatus;
    metadata: unknown;
  }
): CollectionInvoiceResult | null {
  if (tx.status !== TransactionStatus.AWAITING_PAYMENT) return null;
  const meta =
    tx.metadata && typeof tx.metadata === "object" && !Array.isArray(tx.metadata)
      ? (tx.metadata as Record<string, unknown>)
      : {};
  const expiresAt =
    typeof meta.expiresAt === "string" ? new Date(meta.expiresAt) : null;
  if (!expiresAt || expiresAt.getTime() <= Date.now()) return null;

  return {
    reference: tx.reference,
    amountKobo: tx.amountKobo,
    qrImageUrl: typeof meta.qrImageUrl === "string" ? meta.qrImageUrl : "",
    checkoutUrl:
      typeof meta.checkoutUrl === "string" ? meta.checkoutUrl : undefined,
    paymentChannel:
      meta.paymentChannel === "visa_qr" ? "visa_qr" : "checkout_link",
    expiresAt,
  };
}

export async function createBusinessCollectionPayment(params: {
  publicCode: string;
  requestToken: string;
  payerName: string;
  payerPhone?: string;
  payerReference?: string;
  amountKobo?: number;
}): Promise<{
  invoice: CollectionInvoiceResult;
  paymentId: string;
  baseAmountKobo: number;
  platformFeeKobo: number;
  grossAmountKobo: number;
}> {
  if (!isCollectCampaignPaymentsEnabled()) {
    throw new Error("COLLECTION_CAMPAIGN_PAYMENTS_DISABLED");
  }

  const campaign = await getPublicBusinessCollection(params.publicCode);
  if (!campaign || !campaign.active) throw new Error("COLLECTION_NOT_FOUND");
  if (!canFundWallet(campaign.owner)) throw new Error("KYC_REQUIRED");

  const payerName = params.payerName.trim();
  if (payerName.length < 2) throw new Error("PAYER_NAME_REQUIRED");

  const requestToken = params.requestToken.trim();
  if (requestToken.length < 12 || requestToken.length > 128) {
    throw new Error("INVALID_REQUEST_TOKEN");
  }

  const existing = await prisma.businessCollectionPayment.findUnique({
    where: { requestToken },
  });
  if (existing) {
    if (existing.campaignId !== campaign.id) {
      throw new Error("INVALID_REQUEST_TOKEN");
    }
    if (existing.status === BusinessCollectionPaymentStatus.PAID) {
      throw new Error("COLLECTION_REQUEST_ALREADY_PAID");
    }
    if (existing.paymentReference) {
      const tx = await prisma.transaction.findUnique({
        where: { reference: existing.paymentReference },
      });
      const invoice = tx ? invoiceFromExisting(tx) : null;
      if (invoice) {
        return {
          invoice,
          paymentId: existing.id,
          baseAmountKobo: existing.baseAmountKobo,
          platformFeeKobo: existing.platformFeeKobo,
          grossAmountKobo: existing.grossAmountKobo,
        };
      }
    }
  }

  const baseAmountKobo =
    campaign.amountMode === BusinessCollectionAmountMode.FIXED
      ? campaign.fixedAmountKobo ?? 0
      : params.amountKobo ?? 0;

  if (baseAmountKobo < 10_000) {
    throw new Error("COLLECTION_MIN_AMOUNT");
  }

  const platformFeeKobo = businessCollectionFeeKobo(baseAmountKobo);
  const grossAmountKobo = baseAmountKobo + platformFeeKobo;
  const cycleKey = businessCollectionCycleKey(campaign.frequency);

  const payment = existing
    ? await prisma.businessCollectionPayment.update({
        where: { id: existing.id },
        data: {
          cycleKey,
          payerName: payerName.slice(0, 100),
          payerPhone: params.payerPhone?.trim().slice(0, 32) || null,
          payerReference: params.payerReference?.trim().slice(0, 80) || null,
          baseAmountKobo,
          platformFeeKobo,
          grossAmountKobo,
          status: BusinessCollectionPaymentStatus.PENDING,
          paymentReference: null,
          paidAt: null,
        },
      })
    : await prisma.businessCollectionPayment.create({
        data: {
          campaignId: campaign.id,
          cycleKey,
          payerName: payerName.slice(0, 100),
          payerPhone: params.payerPhone?.trim().slice(0, 32) || null,
          payerReference: params.payerReference?.trim().slice(0, 80) || null,
          baseAmountKobo,
          platformFeeKobo,
          grossAmountKobo,
          requestToken,
        },
      });

  try {
    const invoice = await createCollectionInvoice(
      campaign.owner,
      grossAmountKobo,
      `${campaign.name} · ${cycleKey}`,
      {
        source: "business_collection",
        extraMetadata: {
          campaign_id: campaign.id,
          business_collection_payment_id: payment.id,
          payer_name: payment.payerName,
          payer_reference: payment.payerReference ?? "",
          base_amount_kobo: String(baseAmountKobo),
          platform_fee_kobo: String(platformFeeKobo),
          merchant_credit_kobo: String(baseAmountKobo),
        },
        persistedMetadata: {
          source: "business_collection",
          businessCollectionCampaignId: campaign.id,
          businessCollectionPaymentId: payment.id,
          merchantCreditKobo: baseAmountKobo,
          platformFeeKobo,
        },
      }
    );

    await prisma.businessCollectionPayment.update({
      where: { id: payment.id },
      data: { paymentReference: invoice.reference },
    });

    return {
      invoice,
      paymentId: payment.id,
      baseAmountKobo,
      platformFeeKobo,
      grossAmountKobo,
    };
  } catch (err) {
    await prisma.businessCollectionPayment.update({
      where: { id: payment.id },
      data: { status: BusinessCollectionPaymentStatus.CANCELLED },
    });
    throw err;
  }
}

export async function reconcileBusinessCollectionPayment(
  reference: string,
  options?: { notify?: boolean }
) {
  const payment = await prisma.businessCollectionPayment.findUnique({
    where: { paymentReference: reference },
    include: {
      campaign: { include: { owner: true } },
    },
  });
  if (!payment) return null;
  if (payment.status === BusinessCollectionPaymentStatus.PAID) return payment;

  const updated = await prisma.businessCollectionPayment.update({
    where: { id: payment.id },
    data: {
      status: BusinessCollectionPaymentStatus.PAID,
      paidAt: new Date(),
    },
  });

  if (options?.notify !== false) {
    const lines = [
      "Collection received ✅",
      "",
      `*${payment.campaign.name}*`,
      `Payer: ${payment.payerName}`,
      payment.payerReference
        ? `Reference: ${payment.payerReference}`
        : "",
      `Amount: ${formatNaira(payment.baseAmountKobo)}`,
      payment.platformFeeKobo > 0
        ? `Iwulo fee paid by payer: ${formatNaira(payment.platformFeeKobo)}`
        : "",
      `Payment ref: ${reference}`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await sendText(payment.campaign.owner.phone, lines);
    } catch (err) {
      console.warn("Business collection notification failed:", err);
    }
  }

  return updated;
}
