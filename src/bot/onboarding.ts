import { AccountType, ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { privacyUrl, termsUrl } from "../config/app.js";
import { updateSession, resetSession, getSession, getContext } from "../db/session.js";
import { completeOnboarding, needsOnboarding } from "./onboarding-store.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { sendButtons, sendList, sendText } from "../services/whatsapp.js";
import { firstNameFromProfile } from "../utils/greeting.js";
import { stepHeader, withTrustFooter } from "./progress-ui.js";
import { MENU_ACTIONS } from "./states.js";
import { isBusinessAccount, setUserAccountType } from "../services/account-type.js";

export { needsOnboarding, completeOnboarding } from "./onboarding-store.js";

const ONBOARDING_STEPS = 2;

async function finishOnboarding(phone: string, user: User, sessionId: string): Promise<User> {
  const updated = await completeOnboarding(user.id);
  await resetSession(sessionId);
  const { sendMainMenuToUser } = await import("./menu.js");
  await sendMainMenuToUser(phone, updated);
  return updated;
}

export async function sendOnboardingWelcome(phone: string, user: User) {
  const lang = getUserLanguage(user);
  const name = firstNameFromProfile(user.displayName);
  const header = stepHeader(lang, "onboardingWelcomeTitle", 1, ONBOARDING_STEPS);
  const voiceTip = t(lang, "onboardingVoiceTip");
  const body = name
    ? t(lang, "onboardingWelcomePersonal", { name, voiceTip })
    : t(lang, "onboardingWelcomeGeneric", { voiceTip });

  await sendButtons(phone, `${header}\n\n${body}`, [
    { id: MENU_ACTIONS.ONBOARDING_NEXT, title: t(lang, "onboardingNext") },
  ]);
}

export async function sendOnboardingConsent(phone: string, user: User) {
  const lang = getUserLanguage(user);
  const header = stepHeader(lang, "onboardingConsentTitle", 2, ONBOARDING_STEPS);
  const body = withTrustFooter(lang, t(lang, "onboardingConsentBody"), "onboardingTrustFooter");
  const disclaimer = t(lang, "onboardingConsentDisclaimer");

  await sendList(
    phone,
    `${header}\n\n${body}\n\n${disclaimer}`,
    t(lang, "onboardingReview"),
    [
      {
        title: t(lang, "onboardingLegalSection"),
        rows: [
          {
            id: MENU_ACTIONS.ONBOARDING_TERMS,
            title: t(lang, "onboardingTermsRow"),
            description: t(lang, "menuDescTerms"),
          },
          {
            id: MENU_ACTIONS.ONBOARDING_PRIVACY,
            title: t(lang, "onboardingPrivacyRow"),
            description: t(lang, "menuDescPrivacy"),
          },
          {
            id: MENU_ACTIONS.ONBOARDING_CONTINUE,
            title: t(lang, "onboardingContinue"),
            description: t(lang, "menuDescAgreeContinue"),
          },
        ],
      },
    ]
  );
}

export async function startOnboarding(phone: string, user: User, sessionId: string, context: SessionContext) {
  await updateSession(sessionId, {
    state: ConversationState.ONBOARDING,
    context: { ...context, onboardingStep: 1 },
  });
  await sendOnboardingWelcome(phone, user);
}

export async function handleOnboarding(
  phone: string,
  user: User,
  sessionId: string,
  rawInput: string,
  step: number
): Promise<User | null> {
  const lang = getUserLanguage(user);
  const input = rawInput.trim();

  if (input === MENU_ACTIONS.ONBOARDING_TERMS) {
    await sendText(phone, t(lang, "onboardingLegalLinks", { termsUrl: termsUrl(), privacyUrl: privacyUrl() }));
    await sendOnboardingConsent(phone, user);
    return null;
  }

  if (input === MENU_ACTIONS.ONBOARDING_PRIVACY) {
    await sendText(phone, t(lang, "onboardingPrivacyLink", { privacyUrl: privacyUrl() }));
    await sendOnboardingConsent(phone, user);
    return null;
  }

  if (step === 1 && input === MENU_ACTIONS.ONBOARDING_NEXT) {
    const session = await getSession(user.id);
    const ctx = getContext(session);
    await updateSession(sessionId, {
      state: ConversationState.ONBOARDING,
      context: { ...ctx, onboardingStep: 2 },
    });
    await sendOnboardingConsent(phone, user);
    return null;
  }

  if (step >= 2 && input === MENU_ACTIONS.ONBOARDING_CONTINUE) {
    return finishOnboarding(phone, user, sessionId);
  }

  if (step >= 2) {
    await sendOnboardingConsent(phone, user);
  } else {
    await sendOnboardingWelcome(phone, user);
  }
  return null;
}

export async function promptOpenBusinessAccount(phone: string, user: User): Promise<void> {
  const lang = getUserLanguage(user);

  if (isBusinessAccount(user)) {
    await sendText(phone, t(lang, "businessAccountAlreadyOpen"));
    const { sendMainMenuToUser } = await import("./menu.js");
    await sendMainMenuToUser(phone, user);
    return;
  }

  await sendButtons(phone, t(lang, "openBusinessAccountBody"), [
    { id: MENU_ACTIONS.ACCOUNT_BUSINESS, title: t(lang, "openBusinessAccountConfirm") },
    { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
  ]);
}

export async function activateBusinessAccount(phone: string, user: User): Promise<User> {
  const lang = getUserLanguage(user);

  if (isBusinessAccount(user)) {
    await sendText(phone, t(lang, "businessAccountAlreadyOpen"));
    return user;
  }

  const updated = await setUserAccountType(user.id, AccountType.BUSINESS);
  await sendText(phone, t(lang, "businessAccountOpened"));
  const { sendMainMenuToUser } = await import("./menu.js");
  await sendMainMenuToUser(phone, updated);
  return updated;
}

export async function tryHandleBusinessAccountAction(phone: string, user: User, input: string): Promise<boolean> {
  if (input === MENU_ACTIONS.OPEN_BUSINESS_ACCOUNT) {
    await promptOpenBusinessAccount(phone, user);
    return true;
  }

  if (input === MENU_ACTIONS.ACCOUNT_BUSINESS) {
    await activateBusinessAccount(phone, user);
    return true;
  }

  return false;
}
