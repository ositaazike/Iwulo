import type { FastifyInstance, FastifyRequest } from "fastify";
import {
  parsePaystackWebhook,
  verifyPaystackSignature,
  verifyTransaction,
} from "../services/paystack.js";
import { handlePaymentChargeSuccess } from "../services/electricity.js";
import {
  handleTransferFailed,
  handleTransferSuccess,
} from "../services/airtime-buy.js";
import { parsePhoneFromBrandEmail } from "../config/brand.js";
import { claimWebhook, completeWebhook, failWebhook } from "../utils/helpers.js";

interface PaystackRequest extends FastifyRequest {
  rawBody?: string | Buffer;
}

function recipientAccountFromEvent(event: ReturnType<typeof parsePaystackWebhook>): string | undefined {
  const data = event.data;
  return (
    data.authorization?.account_number ??
    data.dedicated_account?.account_number ??
    data.account_number ??
    (data.metadata?.receiver_account_number as string | undefined) ??
    (data.metadata?.account_number as string | undefined)
  );
}

export async function registerPaystackWebhook(app: FastifyInstance): Promise<void> {
  app.post("/webhooks/paystack", async (request: PaystackRequest, reply) => {
    const rawBody =
      typeof request.rawBody === "string"
        ? request.rawBody
        : request.rawBody?.toString("utf8") ?? "";

    const signature = request.headers["x-paystack-signature"] as string | undefined;

    if (!rawBody || !verifyPaystackSignature(rawBody, signature)) {
      return reply.status(401).send("Invalid signature");
    }

    reply.status(200).send("OK");

    try {
      const event = parsePaystackWebhook(rawBody);
      const eventId = `${event.event}_${event.data.reference}_${event.data.amount}`;
      const claimed = await claimWebhook(eventId, "paystack");
      if (!claimed) return;

      try {
        const recipientAccountNumber = recipientAccountFromEvent(event);

        if (event.event === "charge.success" && event.data.status === "success") {
          const verified = await verifyTransaction(event.data.reference);
          if (
            verified.reference !== event.data.reference ||
            verified.status !== "success" ||
            verified.amount !== event.data.amount
          ) {
            throw new Error("PAYSTACK_REQUERY_MISMATCH");
          }
        }

        if (event.event === "dedicatedaccount.credit") {
        await handlePaymentChargeSuccess({
          reference: event.data.reference,
          amount: event.data.amount,
          phone: undefined,
          metadata: event.data.metadata,
          recipientAccountNumber,
          providerId: "paystack",
        });
      } else if (event.event === "charge.success" && event.data.status === "success") {
        const email = event.data.customer?.email ?? "";
        const phoneFromEmail = parsePhoneFromBrandEmail(email) ?? undefined;

        await handlePaymentChargeSuccess({
          reference: event.data.reference,
          amount: event.data.amount,
          phone: phoneFromEmail ?? (event.data.metadata?.phone as string | undefined),
          metadata: event.data.metadata,
          recipientAccountNumber,
          providerId: "paystack",
        });
      }

      if (event.event === "transfer.success" && event.data.status === "success") {
        await handleTransferSuccess(event.data.reference);
      }

        if (event.event === "transfer.failed" || event.event === "transfer.reversed") {
          await handleTransferFailed(event.data.reference);
        }

        await completeWebhook(eventId);
      } catch (err) {
        await failWebhook(eventId, err);
        throw err;
      }
    } catch (err) {
      console.error("Paystack webhook error:", err);
    }
  });
}
