import {
  KycStatus,
  TransactionStatus,
  TransactionType,
  type Prisma,
  type User,
} from "@prisma/client";
import type { PayoutDestination } from "../constants/payout-destination.js";
import { brandEmail } from "../config/brand.js";
import { getQuidaxSettlementBank } from "../config/env.js";
import { prisma } from "../db/client.js";
import { updateUserWallet } from "../db/session.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { sendText } from "./whatsapp.js";
import { formatNaira, generateReference } from "../utils/helpers.js";
import {
  addOffRampBankAccount,
  confirmOffRamp,
  fetchOffRampTransaction,
  getSellQuote,
  initiateOffRamp,
  ngnStringToKobo,
  type QuidaxNetwork,
} from "./ramp/quidax.js";

export const CRYPTO_OFFRAMP_EXPIRY_MS = 30 * 60 * 1000;
export const CRYPTO_MIN_USDT = 1;

export interface CryptoOfframpMetadata {
  partner: "quidax";
  asset: "usdt";
  network: QuidaxNetwork;
  fromAmount: string;
  expectedNgn: string;
  depositAddress: string;
  depositTag?: string;
  quidaxReference?: string;
  payoutBankLast4: string;
  payoutBankName?: string;
  payoutDestination?: PayoutDestination;
  actualNgn?: string;
  expiresAt: string;
}

export interface CryptoOfframpSession {
  reference: string;
  fromAmount: string;
  expectedNgn: string;
  depositAddress: string;
  depositTag?: string;
  network: QuidaxNetwork;
  payoutBankLast4: string;
  payoutBankName?: string;
  expiresAt: Date;
}

export function canSellCrypto(user: User): boolean {
  return (
    user.kycStatus === KycStatus.BANK_VERIFIED &&
    !!user.kycBankCode &&
    !!user.kycBankAccountNumber &&
    !!user.kycFirstName &&
    !!user.kycLastName
  );
}

function customerEmail(userId: string): string {
  return brandEmail(userId);
}

function parseMetadata(raw: unknown): CryptoOfframpMetadata | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  if (m.partner !== "quidax" || typeof m.depositAddress !== "string") return null;
  return m as unknown as CryptoOfframpMetadata;
}

export async function getCryptoSellQuote(
  fromAmount: string,
  network: QuidaxNetwork
): Promise<{ fee: string; toAmount: string }> {
  const quote = await getSellQuote({
    token: "usdt",
    tokenAmount: fromAmount,
    network,
  });
  return { fee: quote.fee, toAmount: quote.to_amount };
}

export async function createCryptoOfframp(
  user: User,
  params: { network: QuidaxNetwork; fromAmount: string; payoutDestination?: PayoutDestination }
): Promise<CryptoOfframpSession> {
  if (!canSellCrypto(user)) {
    throw new Error("CRYPTO_KYC_REQUIRED");
  }

  const payoutDestination = params.payoutDestination ?? "bank";
  if (payoutDestination === "spend_balance" && !getQuidaxSettlementBank()) {
    throw new Error("CRYPTO_SPEND_NOT_CONFIGURED");
  }

  const amount = parseFloat(params.fromAmount);
  if (!Number.isFinite(amount) || amount < CRYPTO_MIN_USDT) {
    throw new Error("CRYPTO_MIN_AMOUNT");
  }

  const reference = generateReference("CR");
  const expiresAt = new Date(Date.now() + CRYPTO_OFFRAMP_EXPIRY_MS);

  const initiated = await initiateOffRamp({
    merchantReference: reference,
    fromCurrency: "usdt",
    fromAmount: params.fromAmount,
    network: params.network,
    customer: {
      email: customerEmail(user.id),
      firstName: user.kycFirstName!,
      lastName: user.kycLastName!,
    },
  });

  if (payoutDestination === "spend_balance") {
    const settlement = getQuidaxSettlementBank()!;
    await addOffRampBankAccount({
      merchantReference: reference,
      bankCode: settlement.bankCode,
      accountNumber: settlement.accountNumber,
    });
  } else {
    await addOffRampBankAccount({
      merchantReference: reference,
      bankCode: user.kycBankCode!,
      accountNumber: user.kycBankAccountNumber!,
    });
  }

  const deposit = await confirmOffRamp(reference);
  const expectedNgn = initiated.to_amount;

  const payoutBankLast4 =
    payoutDestination === "spend_balance"
      ? (getQuidaxSettlementBank()?.accountNumber.slice(-4) ?? "****")
      : (user.kycBankAccountLast4 ?? user.kycBankAccountNumber!.slice(-4));

  const metadata: CryptoOfframpMetadata = {
    partner: "quidax",
    asset: "usdt",
    network: params.network,
    fromAmount: params.fromAmount,
    expectedNgn,
    depositAddress: deposit.address,
    depositTag: deposit.tag ?? undefined,
    quidaxReference: initiated.reference,
    payoutBankLast4,
    payoutBankName: payoutDestination === "bank" ? (user.kycBankName ?? undefined) : "iwulo",
    payoutDestination,
    expiresAt: expiresAt.toISOString(),
  };

  await prisma.transaction.create({
    data: {
      userId: user.id,
      reference,
      type: TransactionType.CRYPTO_OFFRAMP,
      status: TransactionStatus.AWAITING_PAYMENT,
      amountKobo: ngnStringToKobo(expectedNgn),
      metadata: metadata as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    reference,
    fromAmount: params.fromAmount,
    expectedNgn,
    depositAddress: deposit.address,
    depositTag: deposit.tag ?? undefined,
    network: params.network,
    payoutBankLast4: metadata.payoutBankLast4,
    payoutBankName: metadata.payoutBankName,
    expiresAt,
  };
}

export async function markCryptoOfframpProcessing(merchantReference: string): Promise<void> {
  const tx = await prisma.transaction.findUnique({ where: { reference: merchantReference } });
  if (!tx || tx.type !== TransactionType.CRYPTO_OFFRAMP) return;
  if (tx.status === TransactionStatus.COMPLETED || tx.status === TransactionStatus.FAILED) return;

  await prisma.transaction.update({
    where: { reference: merchantReference },
    data: { status: TransactionStatus.PROCESSING },
  });

  const user = await prisma.user.findUnique({ where: { id: tx.userId } });
  if (!user) return;

  const lang = getUserLanguage(user);
  const meta = parseMetadata(tx.metadata);
  await sendText(
    user.phone,
    t(lang, "cryptoOfframpProcessing", {
      amount: meta?.fromAmount ?? "",
      ref: merchantReference,
    })
  );
}

export async function completeCryptoOfframp(merchantReference: string): Promise<void> {
  const tx = await prisma.transaction.findUnique({
    where: { reference: merchantReference },
    include: { user: true },
  });
  if (!tx || tx.type !== TransactionType.CRYPTO_OFFRAMP) return;
  if (tx.status === TransactionStatus.COMPLETED) return;

  const remote = await fetchOffRampTransaction(merchantReference);
  if (remote.status !== "completed" || remote.fiat_payout?.status !== "completed") {
    throw new Error("CRYPTO_NOT_COMPLETED");
  }

  const actualNgn = remote.fiat_payout.amount ?? remote.to_amount;
  const meta = parseMetadata(tx.metadata) ?? ({} as CryptoOfframpMetadata);

  await prisma.transaction.update({
    where: { reference: merchantReference },
    data: {
      status: TransactionStatus.COMPLETED,
      amountKobo: ngnStringToKobo(actualNgn),
      metadata: {
        ...meta,
        actualNgn,
        quidaxReference: remote.public_id,
      } as unknown as Prisma.InputJsonValue,
    },
  });

  const lang = getUserLanguage(tx.user);
  const amountKobo = ngnStringToKobo(actualNgn);

  if (meta.payoutDestination === "spend_balance") {
    await updateUserWallet(tx.userId, amountKobo);
    await sendText(
      tx.user.phone,
      t(lang, "cryptoOfframpPaidSpend", {
        amount: formatNaira(amountKobo),
        balance: formatNaira(
          (await prisma.user.findUnique({ where: { id: tx.userId } }))!.walletBalanceKobo
        ),
        ref: merchantReference,
      })
    );
    return;
  }

  await sendText(
    tx.user.phone,
    t(lang, "cryptoOfframpPaidBank", {
      amount: formatNaira(amountKobo),
      bank: meta.payoutBankName ?? "bank",
      last4: meta.payoutBankLast4 ?? "****",
      ref: merchantReference,
    })
  );
}

export async function failCryptoOfframp(
  merchantReference: string,
  errorMessage?: string
): Promise<void> {
  const tx = await prisma.transaction.findUnique({
    where: { reference: merchantReference },
    include: { user: true },
  });
  if (!tx || tx.type !== TransactionType.CRYPTO_OFFRAMP) return;
  if (tx.status === TransactionStatus.COMPLETED) return;

  await prisma.transaction.update({
    where: { reference: merchantReference },
    data: { status: TransactionStatus.FAILED },
  });

  const lang = getUserLanguage(tx.user);
  await sendText(
    tx.user.phone,
    t(lang, "cryptoOfframpFailed", {
      ref: merchantReference,
      reason: errorMessage ?? t(lang, "errorGeneric"),
    })
  );
}

export interface QuidaxWebhookPayload {
  event: string;
  data: {
    merchant_reference?: string;
    status?: string;
    error_message?: string | null;
    fiat_payout?: { status?: string };
  };
}

export async function handleQuidaxWebhookEvent(payload: QuidaxWebhookPayload): Promise<void> {
  const ref = payload.data.merchant_reference;
  if (!ref) return;

  switch (payload.event) {
    case "sell_transaction.processing":
      await markCryptoOfframpProcessing(ref);
      break;
    case "sell_transaction.successful":
      await completeCryptoOfframp(ref);
      break;
    case "sell_transaction.failed":
      await failCryptoOfframp(ref, payload.data.error_message ?? undefined);
      break;
    default:
      break;
  }
}
