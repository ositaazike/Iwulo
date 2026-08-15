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
import { isBusinessAccount } from "../services/account-type.js";
import {
  provisionBusinessAccount,
  provisionBusinessAccountIfNeeded,
  type BusinessProvisionResult,
} from "../services/business-provisioning.js";
import { isValidBvn } from "../services/kyc.js";

export { needsOnboarding, completeOnboarding } from "./onboarding-store.js";

const ONBOARDING_STEPS = 2;

function merchantDisplayName(user: User): string {
  const parts = [user.kycFirstName, user.kycLastName].filter(Boolean);
  if (parts.length) return parts.join(" ");
  if (user.displayName?.trim()) return user.displayName.trim();
  if (user.kycMaskedName?.trim()) return user.kycMaskedName.trim();
  return "iwulo Merchant";
}

export async function notifyBusinessProvisionResult(
  phone: string,
  user: User,
  result: BusinessProvisionResult
): Promise<User> {
  const lang = getUserLanguage(user);

  if (result.status === "ready") {
    await sendText(
      phone,
      t(lang, "businessAccountReadyWithBank", {
        bank: result.bankName,
        account: result.accountNumber,
        name: merchantDisplayName(result.user),
      })
    );
    return result.user;
  }

  if (result.status === "needs_kyc") {
    await sendText(phone, t(lang, "businessAccountNeedsKyc"));
    await sendButtons(phone, t(lang, "navigationPrompt"), [
      { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return result.user;
  }

  if (result.status === "needs_bvn") {
    const session = await getSession(result.user.id);
    await updateSession(session.id, {
      state: ConversationState.IDLE,
      context: { awaitingBusinessBvn: true },
    });
    await sendText(phone, t(lang, "kycEnterBvn"));
    return result.user;
  }

  await sendText(phone, t(lang, "businessAccountContactlessOnly"));
  return result.user;
}

async function finishOnboarding(phone: string, user: User, sessionId: string): Promise<User> {
  let updated = await completeOnboarding(user.id);
  await resetSession(sessionId);

  if (isBusinessAccount(updated)) {
    const result = await provisionBusinessAccountIfNeeded(phone, updated);
    if (result) {
      updated = await notifyBusinessProvisionResult(phone, updated, result);
    }
  }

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

  if (isBusinessAccount(user) && user.dvaAccountNumber) {
    await sendText(phone, t(lang, "businessAccountAlreadyOpen"));
    return user;
  }

  const result = await provisionBusinessAccount(phone, user);
  const updated = await notifyBusinessProvisionResult(phone, user, result);

  if (result.status === "ready" || result.status === "contactless_only") {
    const { sendMainMenuToUser } = await import("./menu.js");
    await sendMainMenuToUser(phone, updated);
  }

  return updated;
}

async function tryHandleBusinessBvn(
  phone: string,
  user: User,
  sessionId: string,
  input: string
): Promise<boolean> {
  const session = await getSession(user.id);
  const context = getContext(session);
  if (!context.awaitingBusinessBvn) return false;

  const lang = getUserLanguage(user);
  const bvn = input.replace(/\D/g, "");

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const { sendMainMenuToUser } = await import("./menu.js");
    await sendMainMenuToUser(phone, user);
    return true;
  }

  if (!isValidBvn(bvn)) {
    await sendText(phone, t(lang, "kycInvalidBvn"));
    return true;
  }

  await updateSession(sessionId, {
    state: ConversationState.IDLE,
    context: { ...context, awaitingBusinessBvn: undefined },
  });

  const result = await provisionBusinessAccount(phone, user, bvn);
  const updated = await notifyBusinessProvisionResult(phone, user, result);
  const { sendMainMenuToUser } = await import("./menu.js");
  await sendMainMenuToUser(phone, updated);
  return true;
}

export async function tryHandleBusinessAccountAction(
  phone: string,
  user: User,
  input: string,
  sessionId?: string
): Promise<boolean> {
  if (sessionId && (await tryHandleBusinessBvn(phone, user, sessionId, input))) {
    return true;
  }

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

/** After login-page signup message sets business type on an onboarded user. */
export async function provisionBusinessAfterSignup(
  phone: string,
  user: User
): Promise<User> {
  const result = await provisionBusinessAccountIfNeeded(phone, user);
  if (!result) return user;
  return notifyBusinessProvisionResult(phone, user, result);
}
