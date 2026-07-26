import type { Prisma } from "@prisma/client";
import { collectionQrUrl } from "../config/app.js";
import { prisma } from "../db/client.js";
import { formatNaira } from "../utils/helpers.js";
import { t, type Language } from "../i18n/index.js";
import { sendImage, sendText } from "./whatsapp.js";

export async function persistCheckoutUrl(
  reference: string,
  checkoutUrl: string
): Promise<void> {
  const tx = await prisma.transaction.findUnique({ where: { reference } });
  if (!tx) return;

  const existing =
    tx.metadata && typeof tx.metadata === "object" && !Array.isArray(tx.metadata)
      ? (tx.metadata as Record<string, unknown>)
      : {};

  await prisma.transaction.update({
    where: { reference },
    data: {
      metadata: { ...existing, checkoutUrl } as Prisma.InputJsonValue,
    },
  });
}

export async function deliverContactlessCheckout(
  phone: string,
  lang: Language,
  amountKobo: number,
  reference: string,
  checkoutUrl: string
): Promise<void> {
  await persistCheckoutUrl(reference, checkoutUrl);

  const caption = `${t(lang, "payLinkTitle", { amount: formatNaira(amountKobo) })}\n\n${t(lang, "payLinkQrCaption")}`;

  try {
    await sendImage(phone, collectionQrUrl(reference), caption);
  } catch (err) {
    console.error("Checkout QR image send failed:", err);
  }

  await sendText(phone, t(lang, "payLinkBody", { url: checkoutUrl }));
}

/** Consumer checkout: payment link only — no merchant-style QR. */
export async function deliverPaymentLink(
  phone: string,
  lang: Language,
  amountKobo: number,
  reference: string,
  checkoutUrl: string
): Promise<void> {
  await persistCheckoutUrl(reference, checkoutUrl);
  await sendText(
    phone,
    `${t(lang, "payLinkTitle", { amount: formatNaira(amountKobo) })}\n\n${t(lang, "payLinkBody", { url: checkoutUrl })}`
  );
}
