import { env, whatsappGraphApiVersion, whatsappGraphUrl } from "../config/env.js";

export interface WhatsAppButton {
  id: string;
  title: string;
}

export interface WhatsAppListRow {
  id: string;
  title: string;
  description?: string;
}

export interface WhatsAppListSection {
  title: string;
  rows: WhatsAppListRow[];
}

export interface InboundMessage {
  id: string;
  from: string;
  profileName?: string;
  type: "text" | "interactive" | "button" | "audio" | "location";
  text?: string;
  buttonId?: string;
  listId?: string;
  audioMediaId?: string;
  audioMimeType?: string;
  audioDurationSec?: number;
  latitude?: number;
  longitude?: number;
  locationName?: string;
  locationAddress?: string;
  /** Set when inbound audio was transcribed to text */
  fromVoice?: boolean;
  voiceConfidence?: number;
  /** WhatsApp Flow completion payload (nfm_reply) */
  nfmReplyJson?: string;
  /** True when WhatsApp marked this message as forwarded (or frequently forwarded). */
  forwarded?: boolean;
  /** True when WhatsApp marked this message as frequently forwarded. */
  frequentlyForwarded?: boolean;
  /** WhatsApp message id this message was sent in reply to, if any. */
  contextMessageId?: string;
}

function authHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${env.WHATSAPP_TOKEN}`,
    "Content-Type": "application/json",
  };
}

async function sendPayload(to: string, payload: Record<string, unknown>): Promise<void> {
  const body = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    ...payload,
  };

  const res = await fetch(whatsappGraphUrl, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("WhatsApp send failed:", res.status, "to:", to, errText);
    if (errText.includes("131030")) {
      console.error(
        "→ Number not in Meta test recipient list. Add it in Meta → WhatsApp → API Setup → Manage phone number list (max 5 in dev mode)."
      );
    }
    throw new Error(`WhatsApp API error: ${res.status}`);
  }
}

export async function sendText(to: string, text: string): Promise<void> {
  await sendPayload(to, {
    type: "text",
    text: { body: text },
  });
}

export async function sendLocation(
  to: string,
  params: {
    latitude: number;
    longitude: number;
    name?: string;
    address?: string;
  }
): Promise<void> {
  const location: Record<string, unknown> = {
    latitude: params.latitude,
    longitude: params.longitude,
  };
  if (params.name) location.name = params.name.slice(0, 256);
  if (params.address) location.address = params.address.slice(0, 256);

  await sendPayload(to, {
    type: "location",
    location,
  });
}

export async function sendImage(to: string, imageUrl: string, caption?: string): Promise<void> {
  const image: Record<string, unknown> = { link: imageUrl };
  if (caption) image.caption = caption.slice(0, 1024);

  await sendPayload(to, {
    type: "image",
    image,
  });
}

export async function sendButtons(
  to: string,
  bodyText: string,
  buttons: WhatsAppButton[]
): Promise<void> {
  await sendPayload(to, {
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: bodyText },
      action: {
        buttons: buttons.slice(0, 3).map((b) => ({
          type: "reply",
          reply: { id: b.id, title: b.title.slice(0, 20) },
        })),
      },
    },
  });
}

/**
 * Interactive CTA URL button (opens link in WhatsApp).
 * Use with https://wa.me/?text=... so the user picks a contact to share to.
 */
export async function sendCtaUrl(
  to: string,
  bodyText: string,
  displayText: string,
  url: string
): Promise<void> {
  await sendPayload(to, {
    type: "interactive",
    interactive: {
      type: "cta_url",
      body: { text: bodyText.slice(0, 1024) },
      action: {
        name: "cta_url",
        parameters: {
          display_text: displayText.slice(0, 20),
          url,
        },
      },
    },
  });
}

/** Opens WhatsApp contact picker with a pre-filled message (no fixed recipient). */
export function buildWhatsAppContactShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function sendList(
  to: string,
  bodyText: string,
  buttonText: string,
  sections: WhatsAppListSection[]
): Promise<void> {
  await sendPayload(to, {
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: bodyText },
      action: {
        button: buttonText.slice(0, 20),
        sections: sections.map((s) => ({
          title: s.title.slice(0, 24),
          rows: s.rows.slice(0, 10).map((r) => ({
            id: r.id,
            title: r.title.slice(0, 24),
            description: r.description?.slice(0, 72),
          })),
        })),
      },
    },
  });
}

export interface SendFlowParams {
  flowId: string;
  flowToken: string;
  cta: string;
  header?: string;
  body: string;
  footer?: string;
  screen?: string;
  data?: Record<string, unknown>;
}

/** Send a published WhatsApp Flow (interactive type flow). */
export async function sendFlow(to: string, params: SendFlowParams): Promise<void> {
  const interactive: Record<string, unknown> = {
    type: "flow",
    body: { text: params.body.slice(0, 1024) },
    action: {
      name: "flow",
      parameters: {
        flow_message_version: "3",
        flow_token: params.flowToken.slice(0, 256),
        flow_id: params.flowId,
        flow_cta: params.cta.slice(0, 20),
        flow_action: "navigate",
        flow_action_payload: {
          screen: params.screen ?? "SELECT_DISCO",
          data: params.data ?? {},
        },
      },
    },
  };

  if (params.header) {
    interactive.header = { type: "text", text: params.header.slice(0, 60) };
  }
  if (params.footer) {
    interactive.footer = { text: params.footer.slice(0, 60) };
  }

  await sendPayload(to, {
    type: "interactive",
    interactive,
  });
}

export function parseInboundMessage(body: unknown): InboundMessage[] {
  const messages: InboundMessage[] = [];
  const payload = body as {
    entry?: Array<{
      changes?: Array<{
        value?: {
          contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
          messages?: Array<{
            id: string;
            from: string;
            type: string;
            context?: {
              id?: string;
              forwarded?: boolean;
              frequently_forwarded?: boolean;
            };
            text?: { body: string };
            interactive?: {
              type: string;
              button_reply?: { id: string };
              list_reply?: { id: string };
              nfm_reply?: {
                response_json: string;
                body?: string;
                name?: string;
              };
            };
            audio?: {
              id: string;
              mime_type?: string;
              seconds?: number;
            };
            location?: {
              latitude: number;
              longitude: number;
              name?: string;
              address?: string;
            };
          }>;
        };
      }>;
    }>;
  };

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const contacts = change.value?.contacts ?? [];
      const nameByWaId = new Map<string, string>();
      for (const c of contacts) {
        if (c.wa_id && c.profile?.name) {
          nameByWaId.set(c.wa_id, c.profile.name.trim());
        }
      }

      for (const msg of change.value?.messages ?? []) {
        const profileName = nameByWaId.get(msg.from);
        const forwarded = msg.context?.forwarded === true;
        const frequentlyForwarded = msg.context?.frequently_forwarded === true;
        const contextMessageId = msg.context?.id;

        if (msg.type === "text" && msg.text?.body) {
          messages.push({
            id: msg.id,
            from: msg.from,
            profileName,
            type: "text",
            text: msg.text.body.trim(),
            forwarded: forwarded || frequentlyForwarded || undefined,
            frequentlyForwarded: frequentlyForwarded || undefined,
            contextMessageId,
          });
        } else if (msg.type === "interactive") {
          const nfmReply = msg.interactive?.nfm_reply;
          if (nfmReply?.response_json) {
            messages.push({
              id: msg.id,
              from: msg.from,
              profileName,
              type: "interactive",
              nfmReplyJson: nfmReply.response_json,
            });
          } else {
            const buttonId = msg.interactive?.button_reply?.id;
            const listId = msg.interactive?.list_reply?.id;
            if (buttonId) {
              messages.push({
                id: msg.id,
                from: msg.from,
                profileName,
                type: "interactive",
                buttonId,
              });
            } else if (listId) {
              messages.push({
                id: msg.id,
                from: msg.from,
                profileName,
                type: "interactive",
                listId,
              });
            }
          }
        } else if (msg.type === "audio" && msg.audio?.id) {
          messages.push({
            id: msg.id,
            from: msg.from,
            profileName,
            type: "audio",
            audioMediaId: msg.audio.id,
            audioMimeType: msg.audio.mime_type,
            audioDurationSec: msg.audio.seconds,
          });
        } else if (msg.type === "location" && msg.location) {
          messages.push({
            id: msg.id,
            from: msg.from,
            profileName,
            type: "location",
            latitude: msg.location.latitude,
            longitude: msg.location.longitude,
            locationName: msg.location.name,
            locationAddress: msg.location.address,
          });
        }
      }
    }
  }

  return messages;
}

/** Download WhatsApp media (voice notes, images, etc.) by media ID. */
export async function downloadMedia(mediaId: string): Promise<Buffer> {
  const metaUrl = `https://graph.facebook.com/${whatsappGraphApiVersion}/${mediaId}`;
  const metaRes = await fetch(metaUrl, {
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` },
  });

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    console.error("WhatsApp media metadata failed:", metaRes.status, errText);
    throw new Error(`WhatsApp media metadata error: ${metaRes.status}`);
  }

  const meta = (await metaRes.json()) as { url?: string };
  if (!meta.url) {
    throw new Error("WhatsApp media metadata missing url");
  }

  const fileRes = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` },
  });

  if (!fileRes.ok) {
    const errText = await fileRes.text();
    console.error("WhatsApp media download failed:", fileRes.status, errText);
    throw new Error(`WhatsApp media download error: ${fileRes.status}`);
  }

  const arrayBuffer = await fileRes.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function notifyAdmin(message: string): Promise<void> {
  if (!env.ADMIN_PHONE) return;
  try {
    await sendText(env.ADMIN_PHONE, `[iwulo Admin] ${message}`);
  } catch (err) {
    console.error("Failed to notify admin:", err);
  }
}
