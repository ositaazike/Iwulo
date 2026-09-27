import { TransactionStatus, TransactionType } from "@prisma/client";

import { parsePhoneFromBrandEmail } from "../config/brand.js";
import { prisma } from "../db/client.js";

import { refundPurchase } from "./household-wallet.js";
import { getWalletLimitKobo } from "../constants/kyc.js";
import { canFundWallet, wouldExceedWalletLimit } from "./kyc.js";

import { billProvider } from "../services/vtpass.js";

import { sendText, notifyAdmin } from "../services/whatsapp.js";

import { formatNaira, phoneToEmail } from "../utils/helpers.js";
import { markPaymentRouteCompleted, validateInboundPayment, type PaymentProviderId } from "./payments/index.js";

import {

  failedVendType,

  formatUnitsLine,

  getUserLanguage,

  t,

  type Language,

} from "../i18n/index.js";



interface TransactionMetadata {

  serviceId?: string;

  meterNumber?: string;

  meterType?: "prepaid" | "postpaid";

  discoName?: string;

  customerName?: string;

}



async function userLang(userId: string): Promise<Language> {

  const user = await prisma.user.findUnique({ where: { id: userId } });

  return getUserLanguage(user ?? { language: "en" });

}



export async function deliverElectricity(

  userId: string,

  phone: string,

  reference: string

): Promise<void> {

  const lang = await userLang(userId);

  const tx = await prisma.transaction.findUnique({ where: { reference } });

  if (!tx || tx.status === TransactionStatus.COMPLETED) return;



  const meta = tx.metadata as TransactionMetadata;

  if (!meta.serviceId || !meta.meterNumber || !meta.meterType) {

    await prisma.transaction.update({

      where: { id: tx.id },

      data: { status: TransactionStatus.FAILED },

    });

    await sendText(phone, t(lang, "transactionError"));

    return;

  }



  await prisma.transaction.update({

    where: { id: tx.id },

    data: { status: TransactionStatus.PROCESSING },

  });



  const amountNaira = tx.amountKobo / 100;



  let result = await billProvider.purchaseElectricity({

    serviceId: meta.serviceId,

    meterNumber: meta.meterNumber,

    meterType: meta.meterType,

    amount: amountNaira,

    phone,

    requestId: tx.vtpassRequestId!,

  });



  if (result.status === "pending" && tx.vtpassRequestId) {

    await new Promise((r) => setTimeout(r, 5000));

    result = await billProvider.requeryTransaction(tx.vtpassRequestId);

  }



  if (result.success && result.status === "delivered") {

    await prisma.transaction.update({

      where: { id: tx.id },

      data: {

        status: TransactionStatus.COMPLETED,

        token: result.token,

        units: result.units,

      },

    });

    try {
      const { linkCompletedTxnToHouseholdLedger } = await import("./household-expense.js");
      await linkCompletedTxnToHouseholdLedger({
        userId,
        transactionId: tx.id,
        reference,
        amountKobo: tx.amountKobo,
        category: "electricity",
      });
    } catch (err) {
      console.error("TXN_LINKED electricity ledger failed:", err);
    }

    if (meta.meterType === "prepaid") {

      await sendText(

        phone,

        t(lang, "tokenDelivered", {

          disco: meta.discoName ?? "",

          meter: meta.meterNumber,

          amount: formatNaira(tx.amountKobo),

          units: formatUnitsLine(result.units),

          token: result.token ?? "Check your meter SMS",

          ref: reference,

        })

      );

    } else {

      await sendText(

        phone,

        t(lang, "billSuccess", {

          disco: meta.discoName ?? "",

          meter: meta.meterNumber,

          customer: meta.customerName ?? "",

          amount: formatNaira(tx.amountKobo),

          ref: reference,

        })

      );

    }

    return;

  }



  await prisma.transaction.update({

    where: { id: tx.id },

    data: { status: TransactionStatus.FAILED_VEND },

  });



  if (tx.type === TransactionType.ELECTRICITY) {

    const paidViaWallet = tx.status === TransactionStatus.PROCESSING;

    if (paidViaWallet) {

      await refundPurchase(userId, tx.amountKobo, tx.metadata);

      await sendText(

        phone,

        t(lang, "failedVendRefund", {

          amount: formatNaira(tx.amountKobo),

          ref: reference,

        })

      );

    } else {

      await sendText(

        phone,

        t(lang, "failedVendPending", {

          type: failedVendType(lang, meta.meterType),

          ref: reference,

        })

      );

    }

  }



  await notifyAdmin(

    `FAILED VEND\nRef: ${reference}\nUser: ${phone}\nAmount: ${formatNaira(tx.amountKobo)}\nError: ${result.message ?? "Unknown"}`

  );

}



export async function processWalletFunding(
  reference: string,
  amountKobo: number,
  phone: string
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user) return;

  const fundingUserId = user.id;

  const { ensurePersonalAccount } = await import("./account-type.js");
  await ensurePersonalAccount(user);
  const lang = getUserLanguage(user);

  const existing = await prisma.transaction.findUnique({ where: { reference } });
  if (existing) {
    if (existing.type !== TransactionType.WALLET_FUNDING) {
      throw new Error("WALLET_FUNDING_REFERENCE_TYPE_MISMATCH");
    }
    if (existing.amountKobo !== amountKobo) {
      throw new Error("WALLET_FUNDING_AMOUNT_MISMATCH");
    }
    if (existing.status === TransactionStatus.COMPLETED) return;
  }

  async function recordReceivedButUncredited(reason: string) {
    await prisma.transaction.upsert({
      where: { reference },
      create: {
        userId: fundingUserId,
        reference,
        type: TransactionType.WALLET_FUNDING,
        status: TransactionStatus.PAID,
        amountKobo,
        metadata: { fundingHoldReason: reason },
      },
      update: {
        status: TransactionStatus.PAID,
        metadata: { fundingHoldReason: reason },
      },
    });
    await notifyAdmin(
      `WALLET FUNDING HELD\nRef: ${reference}\nUser: ${phone}\nAmount: ${formatNaira(amountKobo)}\nReason: ${reason}`
    );
  }

  if (!canFundWallet(user)) {
    await recordReceivedButUncredited("KYC_REQUIRED");
    await sendText(phone, t(lang, "kycRequiredForWallet"));
    return;
  }

  if (wouldExceedWalletLimit(user, amountKobo)) {
    await recordReceivedButUncredited("WALLET_LIMIT");
    await sendText(
      phone,
      t(lang, "kycWalletLimitReached", {
        limit: formatNaira(getWalletLimitKobo(user.kycStatus)),
      })
    );
    return;
  }

  const walletLimitKobo = getWalletLimitKobo(user.kycStatus);

  try {
    const credit = await prisma.$transaction(async (db) => {
      let claimed = 0;

      if (existing) {
        const update = await db.transaction.updateMany({
          where: {
            id: existing.id,
            type: TransactionType.WALLET_FUNDING,
            amountKobo,
            status: { not: TransactionStatus.COMPLETED },
          },
          data: { status: TransactionStatus.COMPLETED },
        });
        claimed = update.count;
      } else {
        const created = await db.transaction.createMany({
          data: [
            {
              userId: user.id,
              reference,
              type: TransactionType.WALLET_FUNDING,
              status: TransactionStatus.COMPLETED,
              amountKobo,
            },
          ],
          skipDuplicates: true,
        });
        claimed = created.count;

        if (claimed === 0) {
          const raced = await db.transaction.findUnique({ where: { reference } });
          if (!raced) throw new Error("WALLET_FUNDING_RACE_MISSING");
          if (
            raced.type !== TransactionType.WALLET_FUNDING ||
            raced.amountKobo !== amountKobo
          ) {
            throw new Error("WALLET_FUNDING_RACE_MISMATCH");
          }
          if (raced.status !== TransactionStatus.COMPLETED) {
            const update = await db.transaction.updateMany({
              where: {
                id: raced.id,
                status: { not: TransactionStatus.COMPLETED },
              },
              data: { status: TransactionStatus.COMPLETED },
            });
            claimed = update.count;
          }
        }
      }

      if (claimed !== 1) {
        const current = await db.user.findUniqueOrThrow({
          where: { id: user.id },
          select: { walletBalanceKobo: true },
        });
        return { credited: false, balance: current.walletBalanceKobo };
      }

      const increment = await db.user.updateMany({
        where: {
          id: user.id,
          walletBalanceKobo: { lte: walletLimitKobo - amountKobo },
        },
        data: { walletBalanceKobo: { increment: amountKobo } },
      });
      if (increment.count !== 1) {
        throw new Error("WALLET_LIMIT_CONCURRENT_DEPOSIT");
      }

      const current = await db.user.findUniqueOrThrow({
        where: { id: user.id },
        select: { walletBalanceKobo: true },
      });
      return { credited: true, balance: current.walletBalanceKobo };
    });

    if (!credit.credited) return;

    await sendText(
      phone,
      t(lang, "walletFunded", {
        amount: formatNaira(amountKobo),
        balance: formatNaira(credit.balance),
      })
    );

    const { notifySalarySavingsOnDeposit } = await import("./budget.js");
    await notifySalarySavingsOnDeposit(user.id, phone, amountKobo, lang);
  } catch (error) {
    if (error instanceof Error && error.message === "WALLET_LIMIT_CONCURRENT_DEPOSIT") {
      await recordReceivedButUncredited("WALLET_LIMIT_CONCURRENT_DEPOSIT");
      await sendText(
        phone,
        t(lang, "kycWalletLimitReached", {
          limit: formatNaira(walletLimitKobo),
        })
      );
      return;
    }
    throw error;
  }
}



export async function processElectricityPayment(

  reference: string,

  phone: string

): Promise<void> {

  const tx = await prisma.transaction.findUnique({ where: { reference } });

  if (!tx || tx.type !== TransactionType.ELECTRICITY) return;

  if (

    tx.status === TransactionStatus.COMPLETED ||

    tx.status === TransactionStatus.PROCESSING

  ) {

    return;

  }



  const lang = await userLang(tx.userId);



  await prisma.transaction.update({

    where: { id: tx.id },

    data: { status: TransactionStatus.PAID },

  });



  await sendText(phone, t(lang, "paymentReceived"));

  await deliverElectricity(tx.userId, phone, reference);

}



export async function handlePaymentChargeSuccess(data: {
  reference: string;
  amount: number;
  phone?: string;
  metadata?: Record<string, unknown>;
  recipientAccountNumber?: string;
  providerId?: PaymentProviderId;
}): Promise<void> {

  const { reference, amount: amountKobo } = data;



  const tx = await prisma.transaction.findUnique({

    where: { reference },

    include: { user: true },

  });



  if (tx) {
    if (
      data.providerId &&
      !(await validateInboundPayment({
        providerId: data.providerId,
        reference,
        amountKobo,
      }))
    ) {
      console.error("SECURITY: rejected payment integrity mismatch", {
        provider: data.providerId,
        reference,
        expectedAmountKobo: tx.amountKobo,
        receivedAmountKobo: amountKobo,
      });
      await notifyAdmin(
        `SECURITY PAYMENT REJECTED\nProvider: ${data.providerId}\nRef: ${reference}\nExpected: ${formatNaira(tx.amountKobo)}\nReceived: ${formatNaira(amountKobo)}`
      );
      return;
    }

    if (data.providerId) {
      await markPaymentRouteCompleted(reference, data.providerId);
    }

    if (tx.type === TransactionType.ELECTRICITY) {
      await processElectricityPayment(reference, tx.user.phone);
    } else if (tx.type === TransactionType.AIRTIME || tx.type === TransactionType.DATA) {
      const { processTelecomPayment } = await import("./telecom.js");
      await processTelecomPayment(reference, tx.user.phone);
    } else if (tx.type === TransactionType.EDUCATION) {
      const { processEducationPayment } = await import("./education.js");
      await processEducationPayment(reference, tx.user.phone);
    } else if (tx.type === TransactionType.GIFT_CARD) {
      const { processGiftCardPayment } = await import("./giftcard.js");
      await processGiftCardPayment(reference, tx.user.phone);
    } else if (tx.type === TransactionType.SHIP_PARCEL) {
      const { processShipParcelPayment } = await import("./logistics-mock.js");
      await processShipParcelPayment(reference, tx.user.phone);
    } else if (tx.type === TransactionType.FLIGHT) {
      const { processFlightPayment } = await import("./flight-booking.js");
      await processFlightPayment(reference, tx.user.phone);
    } else if (tx.type === TransactionType.SUPERMARKET) {
      const { processSupermarketPayment } = await import("./supermarket.js");
      await processSupermarketPayment(reference, tx.user.phone);
    } else if (tx.type === TransactionType.COLLECTION) {
      const { completeCollection } = await import("./collection.js");
      await completeCollection(reference, amountKobo);
    } else if (
      tx.type === TransactionType.WALLET_FUNDING &&
      tx.status !== TransactionStatus.COMPLETED
    ) {
      await processWalletFunding(reference, amountKobo, tx.user.phone);
    }
    return;
  }



  let phone = data.phone ?? (data.metadata?.phone as string | undefined);

  if (!phone && data.recipientAccountNumber) {
    const merchant = await prisma.user.findFirst({
      where: { dvaAccountNumber: data.recipientAccountNumber },
    });
    if (merchant) {
      if (
        data.providerId &&
        merchant.dvaProvider &&
        merchant.dvaProvider !== data.providerId
      ) {
        console.error("SECURITY: DVA provider mismatch", {
          reference,
          inboundProvider: data.providerId,
          expectedProvider: merchant.dvaProvider,
        });
        await notifyAdmin(
          `SECURITY DVA PAYMENT REJECTED\nProvider: ${data.providerId}\nExpected: ${merchant.dvaProvider}\nRef: ${reference}`
        );
        return;
      }
      phone = merchant.phone;
    }
  }

  if (!phone && data.metadata?.custom_fields) {

    const fields = data.metadata.custom_fields as Array<{ variable_name: string; value: string }>;

    const phoneField = fields.find((f) => f.variable_name === "phone");

    phone = phoneField?.value;

  }



  if (!phone) {

    const email = data.metadata?.email as string | undefined;

    if (!phone && email) {
      phone = parsePhoneFromBrandEmail(email) ?? undefined;
    }

  }



  if (!phone) {

    const users = await prisma.user.findMany({ where: { dvaAccountNumber: { not: null } } });

    for (const user of users) {

      if (phoneToEmail(user.phone) === (data.metadata?.email as string)) {

        phone = user.phone;

        break;

      }

      if (
        data.metadata?.accountReference &&
        user.monnifyAccountReference === data.metadata.accountReference
      ) {
        phone = user.phone;
        break;
      }

    }

  }



  if (phone) {

    await processWalletFunding(reference, amountKobo, phone);

  } else {

    console.warn("Payment received but could not match user:", reference);

    await notifyAdmin(`Unmatched payment: ${reference} — ${formatNaira(amountKobo)}`);

  }

}


/** Backward-compatible alias for Paystack webhook imports. */
export const handlePaystackChargeSuccess = handlePaymentChargeSuccess;

