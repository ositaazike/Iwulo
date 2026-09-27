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
import { claimWebhook, completeWebhook, failWebhook } from "../utils/helpers.js";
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

    // Production never accepts an unsigned/invalid callback. Monnify's sandbox
    // may omit the signature, so unsigned sandbox callbacks are accepted only
    // as a trigger for server-to-server transaction verification below.
    if (!sandbox && !signatureValid) {
      return reply.status(401).send("Invalid signature");
    }
    if (sandbox && signature && !signatureValid) {
      return reply.status(401).send("Invalid signature");
    }

    let payload: ReturnType<typeof parseMonnifyWebhook>;
    try {
      payload = parseMonnifyWebhook(rawBody);
    } catch {
      return reply.status(400).send("Invalid payload");
    }

    const eventType = payload.eventType ?? "TRANSACTION";
    const payment = normalizeMonnifyPaymentEvent(payload);
    if (!payment) {
      return reply.status(200).send("OK");
    }

    // Authenticate/parse synchronously, then acknowledge quickly. Processing is
    // idempotent and retryable in our own ledger.
    reply.status(200).send("OK");

    const status = String(payment.status ?? "").toUpperCase();
    const isDisbursement =
      eventType.toUpperCase().includes("DISBURSE") ||
      payment.reference.startsWith("PAYOUT_");
    const eventId =
      `monnify_${eventType}_${payment.reference}_${payment.amountKobo}_${status}`;

    try {
      if (isDisbursement) {
        if (!["PAID", "SUCCESS", "FAILED", "REVERSED"].includes(status)) return;

        const claimed = await claimWebhook(eventId, "monnify");
        if (!claimed) return;
        try {
          if (status === "PAID" || status === "SUCCESS") {
            await handleDisbursementSuccess(payment.reference);
          } else {
            await handleDisbursementFailed(payment.reference);
          }
          await completeWebhook(eventId);
        } catch (error) {
          await failWebhook(eventId, error);
          throw error;
        }
        return;
      }

      if (status !== "PAID") return;

      // Defense in depth: do not credit from webhook fields alone. This also
      // secures Monnify sandbox callbacks where the signature can be absent.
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

      const claimed = await claimWebhook(eventId, "monnify");
      if (!claimed) return;

      try {
        let phone: string | undefined;

        if (
          payment.productType === "RESERVED_ACCOUNT" &&
          payment.accountReference
        ) {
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
        await completeWebhook(eventId);
      } catch (error) {
        await failWebhook(eventId, error);
        throw error;
      }
    } catch (error) {
      console.error(
        "Monnify webhook processing error:",
        error instanceof Error ? error.message : error
      );
    }
  });
}
