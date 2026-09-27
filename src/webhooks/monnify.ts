import type { FastifyInstance, FastifyRequest } from "fastify";
import {
  isMonnifyTestMode,
  normalizeMonnifyPaymentEvent,
  parseMonnifyWebhook,
  verifyMonnifySignature,
  verifyMonnifyTransaction,
} from "../services/monnify.js";
import { handlePaymentChargeSuccess } from "../services/electricity.js";
import {
  handleDisbursementFailed,
  handleDisbursementSuccess,
} from "../services/airtime-buy.js";
import { parsePhoneFromBrandEmail } from "../config/brand.js";
import { markWebhookProcessed, isWebhookProcessed } from "../utils/helpers.js";
import { prisma } from "../db/client.js";

interface MonnifyRequest extends FastifyRequest {
  rawBody?: string | Buffer;
}

export async function registerMonnifyWebhook(app: FastifyInstance): Promise<void> {
  app.post("/webhooks/monnify", async (request: MonnifyRequest, reply) => {
    const rawBody =
      typeof request.rawBody === "string"
        ? request.rawBody
        : request.rawBody?.toString("utf8") ?? "";

    const signature = request.headers["monnify-signature"] as string | undefined;

    if (!rawBody) {
      return reply.status(400).send("Missing body");
    }

    const sandbox = isMonnifyTestMode();
    const signatureValid = verifyMonnifySignature(rawBody, signature);
    if (!sandbox && !signatureValid) {
      return reply.status(401).send("Invalid signature");
    }
    if (sandbox && signature && !signatureValid) {
      return reply.status(401).send("Invalid signature");
    }

    reply.status(200).send("OK");

    try {
      const payload = parseMonnifyWebhook(rawBody);
      const eventType = payload.eventType ?? "TRANSACTION";
      const payment = normalizeMonnifyPaymentEvent(payload);

      if (!payment || payment.status !== "PAID") return;

      // Monnify sandbox may omit monnify-signature. In that environment,
      // transaction requery is mandatory before Iwulo accepts any value.
      // We also requery production collection events for defense in depth.
      if (!eventType.includes("DISBURSE")) {
        const verified = await verifyMonnifyTransaction(payment.reference);
        const verifiedStatus = String(verified.paymentStatus ?? "").toUpperCase();
        const verifiedAmountKobo = Math.round(Number(verified.amountPaid ?? 0) * 100);
        if (
          verifiedStatus !== "PAID" ||
          verifiedAmountKobo !== payment.amountKobo
        ) {
          console.error("SECURITY: Monnify requery mismatch", {
            reference: payment.reference,
            webhookAmountKobo: payment.amountKobo,
            verifiedAmountKobo,
            verifiedStatus,
          });
          return;
        }
      }

      const eventId = `monnify_${payment.reference}_${payment.amountKobo}`;
      if (await isWebhookProcessed(eventId, "monnify")) return;
      const marked = await markWebhookProcessed(eventId, "monnify");
      if (!marked) return;

      if (
        eventType.includes("DISBURSE") ||
        payment.reference.startsWith("PAYOUT_")
      ) {
        if (payment.status === "PAID" || payment.status === "SUCCESS") {
          await handleDisbursementSuccess(payment.reference);
        } else if (payment.status === "FAILED" || payment.status === "REVERSED") {
          await handleDisbursementFailed(payment.reference);
        }
        return;
      }

      let phone: string | undefined;

      if (payment.productType === "RESERVED_ACCOUNT" && payment.accountReference) {
        const normalizedRef = payment.accountReference.replace(/\D/g, "");
        const user = await prisma.user.findFirst({
          where: {
            OR: [
              { phone: normalizedRef },
              { monnifyAccountReference: payment.accountReference },
            ],
          },
        });
        phone = user?.phone;
      }

      if (!phone && payment.customerEmail) {
        phone = parsePhoneFromBrandEmail(payment.customerEmail) ?? undefined;
      }

      if (!phone && payment.metadata?.phone) {
        phone = String(payment.metadata.phone);
      }

      await handlePaymentChargeSuccess({
        reference: payment.reference,
        amount: payment.amountKobo,
        phone,
        metadata: payment.metadata,
        providerId: "monnify",
      });
    } catch (err) {
      console.error("Monnify webhook error:", err);
    }
  });
}
