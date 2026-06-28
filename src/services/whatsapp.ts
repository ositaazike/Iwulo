import { env, whatsappGraphUrl } from "../config/env.js";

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
  type: "text" | "interactive" | "button";
  text?: string;
  buttonId?: string;
  listId?: string;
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
            text?: { body: string };
            interactive?: {
              type: string;
              button_reply?: { id: string };
              list_reply?: { id: string };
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

        if (msg.type === "text" && msg.text?.body) {
          messages.push({
            id: msg.id,
            from: msg.from,
            profileName,
            type: "text",
            text: msg.text.body.trim(),
          });
        } else if (msg.type === "interactive") {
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
      }
    }
  }

  return messages;
}

export async function notifyAdmin(message: string): Promise<void> {
  if (!env.ADMIN_PHONE) return;
  try {
    await sendText(env.ADMIN_PHONE, `[GetPower Admin] ${message}`);
  } catch (err) {
    console.error("Failed to notify admin:", err);
  }
}
