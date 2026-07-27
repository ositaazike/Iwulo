import {
  buildWhatsAppContactShareUrl,
  sendButtons,
  sendCtaUrl,
} from "./whatsapp.js";
import {
  resolveLandingWhatsAppDigits,
  resolveLandingWhatsAppDigitsWithFallback,
} from "../config/landing-whatsapp.js";
import { t, type Language } from "../i18n/index.js";
import { MENU_ACTIONS } from "../bot/states.js";

/** Pre-filled message the admin shares to a family WhatsApp contact. */
export function buildHouseholdInviteShareText(params: {
  familyName: string;
  inviteCode: string;
  botDigits?: string | null;
}): string {
  const { familyName, inviteCode, botDigits } = params;
  const joinLine = botDigits
    ? `Tap to join iwulo and send the code:\nhttps://wa.me/${botDigits}?text=${encodeURIComponent(`join ${inviteCode}`)}`
    : `Open iwulo on WhatsApp and send:\njoin ${inviteCode}`;

  return (
    `You're invited to *${familyName}* on iwulo 👨‍👩‍👧\n\n` +
    `Invite code: *${inviteCode}*\n\n` +
    `${joinLine}\n\n` +
    `This links your WhatsApp number to the family budget.`
  );
}

export async function sendHouseholdInviteShare(
  phone: string,
  lang: Language,
  params: { familyName: string; inviteCode: string }
): Promise<void> {
  const botDigits =
    resolveLandingWhatsAppDigits() ??
    (await resolveLandingWhatsAppDigitsWithFallback());

  const shareText = buildHouseholdInviteShareText({
    familyName: params.familyName,
    inviteCode: params.inviteCode,
    botDigits,
  });
  const shareUrl = buildWhatsAppContactShareUrl(shareText);

  await sendCtaUrl(
    phone,
    t(lang, "householdInviteMessage", {
      name: params.familyName,
      code: params.inviteCode,
    }),
    t(lang, "householdInviteShareCta"),
    shareUrl
  );

  await sendButtons(phone, t(lang, "householdInviteShareHint"), [
    { id: MENU_ACTIONS.BUDGET_FAMILY_VIEW, title: t(lang, "householdViewAction") },
    { id: MENU_ACTIONS.BUDGET_FAMILY_MENU, title: t(lang, "householdBackAction") },
    { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
  ]);
}
