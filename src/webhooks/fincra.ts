import type { FastifyInstance, FastifyRequest } from "fastify";
import {
  parseFincraWebhook,
  verifyFincraPayment,
  verifyFincraSignature,
} from "../services/fincra.js";
import { handlePaymentChargeSuccess } from "../services/electricity.js";
import { claimWebhook, completeWebhook, failWebhook } from "../utils/helpers.js";

interface FincraRequest extends FastifyRequest {
  rawBody?: string | Buffer;
}

function merchantReference(payload: ReturnType<typeof parseFincraWebhook>): string | null {
  const data = payload.data;
  if (!data) return null;
  return (
    data.reference ??
    data.merchantReference ??
    data.MerchantReference ??
    null
  );
}

export async function registerFincraWebhook(app: FastifyInstance): Promise<void> {
  app.post("/webhooks/fincra", async (request: FincraRequest, reply) => {
    const rawBody =
      typeof request.rawBody === "string"
        ? request.rawBody
        : request.rawBody?.toString("utf8") ?? "";
    const signature = request.headers.signature as string | undefined;

    if (!rawBody || !verifyFincraSignature(rawBody, signature)) {
      return reply.status(401).send("Invalid signature");
    }

    const payload = parseFincraWebhook(rawBody);
    if (payload.event !== "charge.successful") {
      return reply.status(200).send("OK");
    }

    const reference = merchantReference(payload);
    if (!reference) {
      return reply.status(400).send("Missing reference");
    }

    // Acknowledge an authentic webhook quickly; value is still withheld until
    // the server-to-server verification and local integrity checks below pass.
    reply.status(200).send("OK");

    try {
      const verified = await verifyFincraPayment(reference);
      if (
        verified.reference !== reference ||
        verified.status !== "success" ||
        verified.currency !== "NGN" ||
        verified.amountKobo <= 0
      ) {
        console.warn("Fincra verification rejected", {
          reference,
          status: verified.status,
          currency: verified.currency,
        });
        return;
      }

      const eventId = `fincra_charge_${reference}_${verified.amountKobo}`;
      const claimed = await claimWebhook(eventId, "fincra");
      if (!claimed) return;

      try {
        await handlePaymentChargeSuccess({
          reference,
          amount: verified.amountKobo,
          metadata: verified.metadata ?? payload.data?.metadata,
          providerId: "fincra",
        });
        await completeWebhook(eventId);
      } catch (error) {
        await failWebhook(eventId, error);
        throw error;
      }
    } catch (error) {
      console.error(
        "Fincra webhook verification error:",
        error instanceof Error ? error.message : error
      );
    }
  });
}
