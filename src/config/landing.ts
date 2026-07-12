import type { LoginAccountKind } from "../services/account-type.js";
import {
  buildLandingWhatsAppUrl,
  resolveLandingWhatsAppDigits,
  resolveLandingWhatsAppDigitsWithFallback,
} from "./landing-whatsapp.js";

/**
 * Deep link for landing page CTAs.
 * Set LANDING_WHATSAPP_NUMBER or LANDING_WHATSAPP_URL in production.
 */
export function landingWhatsAppUrl(options?: { accountType?: LoginAccountKind }): string {
  return buildLandingWhatsAppUrl(process.env, options);
}

export function landingWhatsAppNumber(): string | null {
  return resolveLandingWhatsAppDigits(process.env);
}

export async function landingWhatsAppNumberWithFallback(): Promise<string | null> {
  return resolveLandingWhatsAppDigitsWithFallback(process.env);
}

export { resolveLandingWhatsAppDigitsWithFallback } from "./landing-whatsapp.js";
