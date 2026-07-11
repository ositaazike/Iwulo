import type { FastifyInstance, FastifyRequest } from "fastify";
import { verifyQuidaxSignature } from "../services/ramp/quidax.js";
import {
  handleQuidaxWebhookEvent,
  type QuidaxWebhookPayload,
} from "../services/crypto-offramp.js";
import { markWebhookProcessed, isWebhookProcessed } from "../utils/helpers.js";

interface QuidaxRequest extends FastifyRequest {
  rawBody?: string | Buffer;
}

export async function registerQuidaxWebhook(app: FastifyInstance): Promise<void> {
  app.post("/webhooks/quidax", async (request: QuidaxRequest, reply) => {
    const rawBody =
      typeof request.rawBody === "string"
        ? request.rawBody
        : request.rawBody?.toString("utf8") ?? "";

    const signature = request.headers["x-ramp-signature"] as string | undefined;

    if (!rawBody || !verifyQuidaxSignature(rawBody, signature)) {
      return reply.status(401).send("Invalid signature");
    }

    reply.status(200).send("OK");

    try {
      const payload = JSON.parse(rawBody) as QuidaxWebhookPayload;
      const ref = payload.data?.merchant_reference ?? "unknown";
      const eventId = `quidax_${ref}_${payload.event}`;

      if (await isWebhookProcessed(eventId, "quidax")) return;
      const marked = await markWebhookProcessed(eventId, "quidax");
      if (!marked) return;

      await handleQuidaxWebhookEvent(payload);
    } catch (err) {
      console.error("Quidax webhook error:", err);
    }
  });
}
