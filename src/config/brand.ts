/** Product display name (lowercase by brand guideline). */
export const BRAND_NAME = "iwulo";

/** Email domain for Paystack synthetic addresses and wallet identity. */
export const BRAND_EMAIL_DOMAIN = "iwulo.app";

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
