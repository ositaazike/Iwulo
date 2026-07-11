import { BRAND_EMAIL_DOMAIN } from "./brand.js";
import { env } from "./env.js";

/** Public HTTPS base URL for legal pages and links in WhatsApp messages. */
export function publicBaseUrl(): string {
  if (env.PUBLIC_BASE_URL) {
    return env.PUBLIC_BASE_URL.replace(/\/$/, "");
  }
  const webhook = process.env.WEBHOOK_CALLBACK_URL?.trim();
  if (webhook) {
    return webhook.replace(/\/webhooks\/whatsapp\/?$/i, "");
  }
  return `https://${BRAND_EMAIL_DOMAIN}`;
}

export function termsUrl(): string {
  return `${publicBaseUrl()}/legal/terms`;
}

export function privacyUrl(): string {
  return `${publicBaseUrl()}/legal/privacy`;
}

export function collectionQrUrl(reference: string): string {
  return `${publicBaseUrl()}/pay/qr/${encodeURIComponent(reference)}`;
}
