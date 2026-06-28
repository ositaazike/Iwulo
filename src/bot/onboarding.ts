import type { User } from "@prisma/client";
import { prisma } from "../db/client.js";
import { privacyUrl, termsUrl } from "../config/app.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { sendButtons } from "../services/whatsapp.js";
import { firstNameFromProfile } from "../utils/greeting.js";
import { MENU_ACTIONS } from "./states.js";

export function needsOnboarding(user: User): boolean {
  return !user.onboardingCompletedAt;
}

export async function completeOnboarding(userId: string): Promise<User> {
  return prisma.user.update({
    where: { id: userId },
    data: { onboardingCompletedAt: new Date() },
  });
}

export async function sendOnboarding(phone: string, user: User) {
  const lang = getUserLanguage(user);
  const name = firstNameFromProfile(user.displayName);
  const body = name
    ? t(lang, "onboardingIntroPersonal", {
        name,
        termsUrl: termsUrl(),
        privacyUrl: privacyUrl(),
      })
    : t(lang, "onboardingIntroGeneric", {
        termsUrl: termsUrl(),
        privacyUrl: privacyUrl(),
      });

  await sendButtons(phone, body, [
    { id: MENU_ACTIONS.ONBOARDING_CONTINUE, title: t(lang, "onboardingContinue") },
  ]);
}

export async function handleOnboarding(
  phone: string,
  user: User,
  sessionId: string,
  rawInput: string
): Promise<User | null> {
  const lang = getUserLanguage(user);

  if (rawInput === MENU_ACTIONS.ONBOARDING_CONTINUE) {
    const updated = await completeOnboarding(user.id);
    const { resetSession } = await import("../db/session.js");
    const { sendMainMenuToUser } = await import("./menu.js");
    await resetSession(sessionId);
    await sendMainMenuToUser(phone, updated);
    return updated;
  }

  if (rawInput.toLowerCase().includes("terms") || rawInput.toLowerCase().includes("privacy")) {
    const { sendText } = await import("../services/whatsapp.js");
    await sendText(
      phone,
      t(lang, "onboardingLegalLinks", {
        termsUrl: termsUrl(),
        privacyUrl: privacyUrl(),
      })
    );
  }

  await sendOnboarding(phone, user);
  return null;
}
