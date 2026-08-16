import { TransactionStatus, TransactionType } from "@prisma/client";
import { prisma } from "../db/client.js";
import { refundPurchase } from "./household-wallet.js";
import { billProvider } from "./vtpass.js";
import { sendText, notifyAdmin } from "./whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t } from "../i18n/index.js";

interface EducationMetadata {
  productType?: "education";
  serviceId?: string;
  educationExamId?: string;
  educationExamName?: string;
  variationCode?: string;
  planName?: string;
  jambProfileId?: string;
  quantity?: number;
}

export async function deliverEducation(
  userId: string,
  phone: string,
  reference: string
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const lang = getUserLanguage(user ?? { language: "en" });

  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || tx.status === TransactionStatus.COMPLETED) return;

  const meta = tx.metadata as EducationMetadata;
  if (!meta.serviceId || !meta.variationCode || !meta.educationExamName) {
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
  let result = await billProvider.purchaseEducation({
    serviceId: meta.serviceId,
    variationCode: meta.variationCode,
    phone,
    requestId: tx.vtpassRequestId!,
    billersCode: meta.jambProfileId,
    quantity: meta.quantity ?? 1,
    amountNaira,
  });

  if (result.status === "pending" && tx.vtpassRequestId) {
    await new Promise((r) => setTimeout(r, 5000));
    result = await billProvider.requeryTransaction(tx.vtpassRequestId);
  }

  const pin = result.token;

  if (result.success && result.status === "delivered") {
    await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        status: TransactionStatus.COMPLETED,
        token: pin,
      },
    });

    try {
      const { linkCompletedTxnToHouseholdLedger } = await import("./household-expense.js");
      await linkCompletedTxnToHouseholdLedger({
        userId,
        transactionId: tx.id,
        reference,
        amountKobo: tx.amountKobo,
        category: "education",
      });
    } catch (err) {
      console.error("TXN_LINKED education ledger failed:", err);
    }

    await sendText(
      phone,
      t(lang, "educationDelivered", {
        exam: meta.educationExamName,
        plan: meta.planName ?? meta.variationCode ?? "",
        amount: formatNaira(tx.amountKobo),
        pin: pin ?? "—",
        ref: reference,
      })
    );
    return;
  }

  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: TransactionStatus.FAILED_VEND },
  });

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
        type: meta.educationExamName,
        ref: reference,
      })
    );
  }

  await notifyAdmin(
    `FAILED EDUCATION VEND\nRef: ${reference}\nUser: ${phone}\nExam: ${meta.educationExamName}\nError: ${result.message ?? "Unknown"}`
  );
}

export async function processEducationPayment(
  reference: string,
  phone: string
): Promise<void> {
  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx || tx.type !== TransactionType.EDUCATION) return;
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
  await deliverEducation(tx.userId, phone, reference);
}
