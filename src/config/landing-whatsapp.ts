import type { LoginAccountKind } from "../services/account-type.js";
import { loginMessageForKind } from "../services/account-type.js";

/** E.164 digits only, e.g. 2348012345678 */
export function normalizeWaDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

function digitsFromWaUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  const waMe = trimmed.match(/wa\.me\/(\d+)/i)?.[1];
  if (waMe) return waMe;

  try {
    const parsed = new URL(trimmed);
    const phone = parsed.searchParams.get("phone");
    if (phone) return normalizeWaDigits(phone) || null;
  } catch {
    // not a URL
  }

  return null;
}

type LandingWhatsAppEnv = {
  LANDING_WHATSAPP_URL?: string;
  LANDING_WHATSAPP_NUMBER?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
};

/** Resolve iwulo WhatsApp digits from env (no network). */
export function resolveLandingWhatsAppDigits(env: LandingWhatsAppEnv = process.env): string | null {
  const fromUrl = env.LANDING_WHATSAPP_URL ? digitsFromWaUrl(env.LANDING_WHATSAPP_URL) : null;
  if (fromUrl) return fromUrl;

  const raw = env.LANDING_WHATSAPP_NUMBER?.trim();
  if (!raw) return null;

  const digits = normalizeWaDigits(raw);
  return digits || null;
}

export function buildLandingWhatsAppUrl(
  env: LandingWhatsAppEnv = process.env,
  options?: { accountType?: LoginAccountKind; text?: string }
): string {
  const digits = resolveLandingWhatsAppDigits(env);
  if (!digits) return "#how-it-works";

  const text = encodeURIComponent(
    options?.text ??
      (options?.accountType ? loginMessageForKind(options.accountType) : "Hi iwulo")
  );
  return `https://wa.me/${digits}?text=${text}`;
}

/** Fetch display number from Meta when landing env vars are unset (local dev). */
export async function resolveLandingWhatsAppDigitsFromApi(
  env: LandingWhatsAppEnv = process.env
): Promise<string | null> {
  const token = env.WHATSAPP_TOKEN?.trim();
  const phoneId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneId) return null;

  try {
    const res = await fetch(
      `https://graph.facebook.com/v25.0/${phoneId}?fields=display_phone_number`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return null;

    const data = (await res.json()) as { display_phone_number?: string };
    const digits = data.display_phone_number ? normalizeWaDigits(data.display_phone_number) : "";
    return digits || null;
  } catch {
    return null;
  }
}

export async function resolveLandingWhatsAppDigitsWithFallback(
  env: LandingWhatsAppEnv = process.env
): Promise<string | null> {
  return (await resolveLandingWhatsAppDigits(env)) ?? (await resolveLandingWhatsAppDigitsFromApi(env));
}
