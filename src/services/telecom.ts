import { TransactionStatus, TransactionType } from "@prisma/client";
import { prisma } from "../db/client.js";
import { refundPurchase } from "./household-wallet.js";
import { billProvider } from "./vtpass.js";
import { sendText, notifyAdmin } from "./whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { failedVendType, getUserLanguage, t } from "../i18n/index.js";

interface TelecomMetadata {
  productType?: "airtime" | "data";
  serviceId?: string;
  telcoName?: string;
  recipientPhone?: string;
  variationCode?: string;
  planName?: string;
}

export async function deliverTelecom(
  userId: string,
  phone: string,
  reference: string
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const lang = getUserLanguage(user ?? { language: "en" });

  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || tx.status === TransactionStatus.COMPLETED) return;

  const meta = tx.metadata as TelecomMetadata;
  if (!meta.serviceId || !meta.recipientPhone || !meta.productType) {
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
  let result;

  if (meta.productType === "airtime") {
    result = await billProvider.purchaseAirtime({
      serviceId: meta.serviceId,
      recipientPhone: meta.recipientPhone,
      amount: amountNaira,
      phone,
      requestId: tx.vtpassRequestId!,
    });
  } else {
    if (!meta.variationCode) {
      await prisma.transaction.update({
        where: { id: tx.id },
        data: { status: TransactionStatus.FAILED },
      });
      await sendText(phone, t(lang, "transactionError"));
      return;
    }
    result = await billProvider.purchaseData({
      serviceId: meta.serviceId,
      recipientPhone: meta.recipientPhone,
      variationCode: meta.variationCode,
      amount: amountNaira,
      phone,
      requestId: tx.vtpassRequestId!,
    });
  }

  if (result.status === "pending" && tx.vtpassRequestId) {
    await new Promise((r) => setTimeout(r, 5000));
    result = await billProvider.requeryTransaction(tx.vtpassRequestId);
  }

  if (result.success && result.status === "delivered") {
    await prisma.transaction.update({
      where: { id: tx.id },
      data: { status: TransactionStatus.COMPLETED },
    });

    try {
      const { linkCompletedTxnToHouseholdLedger } = await import("./household-expense.js");
      await linkCompletedTxnToHouseholdLedger({
        userId,
        transactionId: tx.id,
        reference,
        amountKobo: tx.amountKobo,
        category: meta.productType === "data" ? "data" : "airtime",
      });
    } catch (err) {
      console.error("TXN_LINKED telecom ledger failed:", err);
    }

    if (meta.productType === "airtime") {
      await sendText(
        phone,
        t(lang, "airtimeDelivered", {
          telco: meta.telcoName ?? "",
          phone: meta.recipientPhone,
          amount: formatNaira(tx.amountKobo),
          ref: reference,
        })
      );
    } else {
      await sendText(
        phone,
        t(lang, "dataDelivered", {
          telco: meta.telcoName ?? "",
          phone: meta.recipientPhone,
          plan: meta.planName ?? "Data bundle",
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

  const paidViaWallet = tx.status === TransactionStatus.PROCESSING;
  if (paidViaWallet && tx.type !== TransactionType.WALLET_FUNDING) {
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
        type:
          meta.productType === "airtime"
            ? "airtime"
            : failedVendType(lang, "prepaid"),
        ref: reference,
      })
    );
  }

  await notifyAdmin(
    `FAILED TELECOM VEND\nRef: ${reference}\nUser: ${phone}\nType: ${meta.productType}\nError: ${result.message ?? "Unknown"}`
  );
}

export async function processTelecomPayment(
  reference: string,
  phone: string
): Promise<void> {
  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || (tx.type !== TransactionType.AIRTIME && tx.type !== TransactionType.DATA)) return;
  if (
    tx.status === TransactionStatus.COMPLETED ||
    tx.status === TransactionStatus.PROCESSING
  ) {
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: tx.userId } });
  const lang = getUserLanguage(user ?? { language: "en" });

  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: TransactionStatus.PAID },
  });

  await sendText(phone, t(lang, "paymentReceived"));
  await deliverTelecom(tx.userId, phone, reference);
}
