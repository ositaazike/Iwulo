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
import {
  needsAccountTypeChoice,
  setUserAccountType,
  isBusinessAccount,
} from "../services/account-type.js";

export { needsOnboarding, completeOnboarding } from "./onboarding-store.js";

const ONBOARDING_STEPS_WITH_TYPE = 3;
const ONBOARDING_STEPS_WITHOUT_TYPE = 2;

function onboardingStepCount(user: User): number {
  return needsAccountTypeChoice(user) ? ONBOARDING_STEPS_WITH_TYPE : ONBOARDING_STEPS_WITHOUT_TYPE;
}

function welcomeStepNumber(user: User): number {
  return needsAccountTypeChoice(user) ? 2 : 1;
}

function consentStepNumber(user: User): number {
  return needsAccountTypeChoice(user) ? 3 : 2;
}

async function finishOnboarding(phone: string, user: User, sessionId: string): Promise<User> {
  const updated = await completeOnboarding(user.id);
  await resetSession(sessionId);
  const { sendMainMenuToUser } = await import("./menu.js");
  await sendMainMenuToUser(phone, updated);
  return updated;
}

export async function sendAccountTypePicker(
  phone: string,
  user: User,
  options?: { switching?: boolean; creating?: boolean }
) {
  const lang = getUserLanguage(user);
  const header = options?.switching
    ? t(lang, "accountTypeSwitchTitle")
    : options?.creating
      ? t(lang, "whatsAppCreateAccountTitle")
      : stepHeader(lang, "onboardingAccountTypeTitle", 1, onboardingStepCount(user));
  const body = options?.switching
    ? t(lang, "accountTypeSwitchBody")
    : options?.creating
      ? t(lang, "whatsAppCreateAccountBody")
      : t(lang, "onboardingAccountTypeBody");

  await sendButtons(phone, `${header}\n\n${body}`, [
    { id: MENU_ACTIONS.ACCOUNT_PERSONAL, title: t(lang, "onboardingAccountPersonal") },
    { id: MENU_ACTIONS.ACCOUNT_BUSINESS, title: t(lang, "onboardingAccountBusiness") },
  ]);
}

export async function sendOnboardingWelcome(phone: string, user: User) {
  const lang = getUserLanguage(user);
  const name = firstNameFromProfile(user.displayName);
  const step = welcomeStepNumber(user);
  const header = stepHeader(lang, "onboardingWelcomeTitle", step, onboardingStepCount(user));
  const voiceTip = t(lang, "onboardingVoiceTip");
  let body: string;
  if (isBusinessAccount(user)) {
    body = name
      ? t(lang, "onboardingWelcomeBusiness", { name, voiceTip })
      : t(lang, "onboardingWelcomeBusinessGeneric", { voiceTip });
  } else if (name) {
    body = t(lang, "onboardingWelcomePersonal", { name, voiceTip });
  } else {
    body = t(lang, "onboardingWelcomeGeneric", { voiceTip });
  }

  await sendButtons(phone, `${header}\n\n${body}`, [
    { id: MENU_ACTIONS.ONBOARDING_NEXT, title: t(lang, "onboardingNext") },
  ]);
}

export async function sendOnboardingConsent(phone: string, user: User) {
  const lang = getUserLanguage(user);
  const step = consentStepNumber(user);
  const header = stepHeader(lang, "onboardingConsentTitle", step, onboardingStepCount(user));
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
  const lang = getUserLanguage(user);

  if (needsAccountTypeChoice(user)) {
    await sendText(phone, t(lang, "whatsAppSignupIntro"));
    await updateSession(sessionId, {
      state: ConversationState.ONBOARDING,
      context: { ...context, onboardingStep: 0 },
    });
    await sendAccountTypePicker(phone, user, { creating: true });
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.ONBOARDING,
    context: { ...context, onboardingStep: 1 },
  });
  await sendOnboardingWelcome(phone, user);
}

async function handleAccountTypeSelection(
  phone: string,
  user: User,
  sessionId: string,
  accountType: AccountType,
  duringOnboarding: boolean
): Promise<User | null> {
  const lang = getUserLanguage(user);
  const updated = await setUserAccountType(user.id, accountType);
  const label =
    accountType === AccountType.BUSINESS
      ? t(lang, "onboardingAccountBusiness")
      : t(lang, "onboardingAccountPersonal");
  await sendText(phone, t(lang, "accountTypeSet", { type: label }));

  if (!duringOnboarding) {
    const { sendMainMenuToUser } = await import("./menu.js");
    await sendMainMenuToUser(phone, updated);
    return updated;
  }

  const session = await getSession(updated.id);
  const ctx = getContext(session);
  await updateSession(sessionId, {
    state: ConversationState.ONBOARDING,
    context: { ...ctx, onboardingStep: 1 },
  });
  await sendOnboardingWelcome(phone, updated);
  return null;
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

  if (input === MENU_ACTIONS.ACCOUNT_PERSONAL) {
    return handleAccountTypeSelection(phone, user, sessionId, AccountType.PERSONAL, step === 0);
  }

  if (input === MENU_ACTIONS.ACCOUNT_BUSINESS) {
    return handleAccountTypeSelection(phone, user, sessionId, AccountType.BUSINESS, step === 0);
  }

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

  if (step === 0) {
    await sendAccountTypePicker(phone, user, { creating: true });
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

  if (step === 1) {
    await sendOnboardingWelcome(phone, user);
  } else if (step >= 2) {
    await sendOnboardingConsent(phone, user);
  } else {
    await sendAccountTypePicker(phone, user, { creating: true });
  }
  return null;
}

export async function handleAccountTypeChange(phone: string, user: User): Promise<void> {
  await sendAccountTypePicker(phone, user, { switching: true });
}

export async function startWhatsAppAccountSignup(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext = {}
): Promise<void> {
  const lang = getUserLanguage(user);

  if (needsOnboarding(user)) {
    await sendText(phone, t(lang, "whatsAppSignupIntro"));
    await startOnboarding(phone, user, sessionId, context);
    return;
  }

  if (!user.accountType) {
    await sendText(phone, t(lang, "whatsAppSignupIntro"));
    await sendAccountTypePicker(phone, user, { creating: true });
    return;
  }

  const typeLabel = isBusinessAccount(user)
    ? t(lang, "onboardingAccountBusiness")
    : t(lang, "onboardingAccountPersonal");
  await sendText(phone, t(lang, "accountAlreadyActive", { type: typeLabel }));
  await sendAccountTypePicker(phone, user, { switching: true });
}

export async function tryHandleAccountTypeAction(
  phone: string,
  user: User,
  sessionId: string,
  input: string
): Promise<boolean> {
  if (input !== MENU_ACTIONS.ACCOUNT_PERSONAL && input !== MENU_ACTIONS.ACCOUNT_BUSINESS) {
    return false;
  }
  const accountType = input === MENU_ACTIONS.ACCOUNT_BUSINESS ? AccountType.BUSINESS : AccountType.PERSONAL;
  await handleAccountTypeSelection(phone, user, sessionId, accountType, false);
  return true;
}
