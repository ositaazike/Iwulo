import type { FastifyInstance } from "fastify";
import { env } from "../config/env.js";
import { markWebhookProcessed, isWebhookProcessed } from "../utils/helpers.js";
import { parseInboundMessage, type InboundMessage } from "../services/whatsapp.js";
import { processVoiceMessage } from "../bot/voice-router.js";
import { routeMessage } from "../bot/router.js";

export async function registerWhatsAppWebhook(app: FastifyInstance): Promise<void> {
  app.get("/webhooks/whatsapp", async (request, reply) => {
    const query = request.query as {
      "hub.mode"?: string;
      "hub.verify_token"?: string;
      "hub.challenge"?: string;
    };

    const mode = query["hub.mode"];
    const token = query["hub.verify_token"];
    const challenge = query["hub.challenge"];

    if (mode === "subscribe" && token === env.WHATSAPP_VERIFY_TOKEN) {
      return reply.status(200).send(challenge);
    }

    return reply.status(403).send("Forbidden");
  });

  app.post("/webhooks/whatsapp", async (request, reply) => {
    reply.status(200).send("OK");

    const body = request.body;
    console.log("[WhatsApp webhook] POST received:", JSON.stringify(body).slice(0, 500));

    const messages = parseInboundMessage(body);
    console.log(`[WhatsApp webhook] Parsed ${messages.length} message(s)`);

    for (const msg of messages) {
      processMessageAsync(msg).catch((err) => {
        console.error("Failed to process WhatsApp message:", err);
      });
    }
  });
}

async function processMessageAsync(msg: InboundMessage): Promise<void> {
  const alreadyProcessed = await isWebhookProcessed(msg.id, "whatsapp");
  if (alreadyProcessed) return;

  const marked = await markWebhookProcessed(msg.id, "whatsapp");
  if (!marked) return;

  if (msg.type === "audio") {
    await processVoiceMessage(msg);
    return;
  }

  await routeMessage(msg);
}
