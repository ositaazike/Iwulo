import type { FastifyInstance, FastifyRequest } from "fastify";
import { env } from "../config/env.js";
import {
  hmacSha256Hex,
  timingSafeEqualHex,
} from "../security/payment-security.js";
import {
  claimWebhook,
  completeWebhook,
  failWebhook,
} from "../utils/helpers.js";
import { parseInboundMessage, type InboundMessage } from "../services/whatsapp.js";
import { processVoiceMessage } from "../bot/voice-router.js";
import { routeMessage } from "../bot/router.js";

interface WhatsAppRequest extends FastifyRequest {
  rawBody?: string | Buffer;
}

function verifyWhatsAppSignature(
  rawBody: string,
  signatureHeader: string | undefined
): boolean {
  const secret = env.WHATSAPP_APP_SECRET?.trim();
  if (!secret || !signatureHeader?.startsWith("sha256=")) return false;

  const received = signatureHeader.slice("sha256=".length);
  const expected = hmacSha256Hex(secret, rawBody);
  return timingSafeEqualHex(expected, received);
}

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

  app.post("/webhooks/whatsapp", async (request: WhatsAppRequest, reply) => {
    const rawBody =
      typeof request.rawBody === "string"
        ? request.rawBody
        : request.rawBody?.toString("utf8") ?? "";

    const signature = request.headers["x-hub-signature-256"] as
      | string
      | undefined;

    if (process.env.NODE_ENV === "production") {
      if (!rawBody || !verifyWhatsAppSignature(rawBody, signature)) {
        return reply.status(401).send("Invalid signature");
      }
    } else if (env.WHATSAPP_APP_SECRET && signature) {
      if (!rawBody || !verifyWhatsAppSignature(rawBody, signature)) {
        return reply.status(401).send("Invalid signature");
      }
    }

    let body: unknown;
    try {
      body = rawBody ? JSON.parse(rawBody) : request.body;
    } catch {
      return reply.status(400).send("Invalid JSON");
    }

    // Acknowledge authentic Meta delivery quickly. Each individual message has
    // its own retry-safe processing claim below.
    reply.status(200).send("OK");

    const messages = parseInboundMessage(body);

    for (const msg of messages) {
      processMessageAsync(msg).catch((err) => {
        console.error(
          "Failed to process WhatsApp message:",
          err instanceof Error ? err.message : err
        );
      });
    }
  });
}

async function processMessageAsync(msg: InboundMessage): Promise<void> {
  const claimed = await claimWebhook(msg.id, "whatsapp");
  if (!claimed) return;

  try {
    if (msg.type === "audio") {
      await processVoiceMessage(msg);
    } else {
      await routeMessage(msg);
    }
    await completeWebhook(msg.id);
  } catch (error) {
    await failWebhook(msg.id, error);
    throw error;
  }
}
