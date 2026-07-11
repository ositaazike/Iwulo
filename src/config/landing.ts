import { env } from "./env.js";

/** E.164 digits only, e.g. 2348012345678 */
function normalizeWaDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

/**
 * Deep link for landing page CTAs.
 * Set LANDING_WHATSAPP_NUMBER (e.g. 2348012345678) in production.
 */
export function landingWhatsAppUrl(): string {
  const raw = env.LANDING_WHATSAPP_NUMBER?.trim();
  if (!raw) {
    return "#how-it-works";
  }
  const digits = normalizeWaDigits(raw);
  if (!digits) {
    return "#how-it-works";
  }
  const text = encodeURIComponent("Hi iwulo");
  return `https://wa.me/${digits}?text=${text}`;
}
