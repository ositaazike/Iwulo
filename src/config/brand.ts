/**
 * Product naming + email helpers, plus visual brand tokens.
 */
export {
  BRAND_NAME,
  BRAND_TAGLINE,
  BRAND_DOMAIN,
  BRAND_EMAIL_DOMAIN,
  colors,
  gradients,
  typography,
  logo,
  naming,
  voice,
  photography,
} from "./brand-tokens.js";

import { BRAND_EMAIL_DOMAIN } from "./brand-tokens.js";

export function brandEmail(localPart: string): string {
  return `${localPart}@${BRAND_EMAIL_DOMAIN}`;
}

export function phoneToBrandEmail(phone: string): string {
  return `${phone}@${BRAND_EMAIL_DOMAIN}`;
}

export function parsePhoneFromBrandEmail(email: string): string | null {
  if (email.endsWith(`@${BRAND_EMAIL_DOMAIN}`)) {
    return email.replace(`@${BRAND_EMAIL_DOMAIN}`, "");
  }
  return null;
}
