import {
  AccountType,
  ConversationState,
  TransactionStatus,
  TransactionType,
  type User,
} from "@prisma/client";
import { getDiscoById, type SessionContext } from "../constants/discos.js";
import { ruleBasedInterpret } from "../services/ai.js";
import { prisma } from "../db/client.js";
import {
  deductWallet,
  getContext,
  getOrCreateUser,
  getSession,
  resetSession,
  setMarketingOptOut,
  syncUserDisplayName,
  touchUserInbound,
  updateSession,
} from "../db/session.js";
import { billProvider } from "../services/vtpass.js";
import { initializeRoutedBankTransfer, initializeRoutedCheckout } from "../services/payments/index.js";
import { assignWalletFundingAccount } from "../services/wallet-dva.js";
import { isValidBvn } from "../services/kyc.js";
import {
  sendButtons,
  sendList,
  sendText,
  type InboundMessage,
} from "../services/whatsapp.js";
import { deliverContactlessCheckout, deliverPaymentLink } from "../services/contactless-pay.js";
import {
  formatNaira,
  generateReference,
  generateVtpassRequestId,
  parseAmountToKobo,
  phoneToEmail,
} from "../utils/helpers.js";
import {
  buildOrderMetadata,
  fulfillOrder,
  paystackMetadataType,
  transactionTypeFromContext,
} from "../services/fulfillment.js";
import { getUserHouseholdMembership } from "../services/household.js";
import { contributorLabel } from "../services/household-contribution.js";
import {
  deductHouseholdWallet,
  isHouseholdBillProduct,
} from "../services/household-wallet.js";
import { showReviewOrder } from "./order-review.js";
import {
  startAirtimeFlow,
  startDataFlow,
  handleSelectTelco,
  handleEnterRecipientPhone,
  handleSelectDataPlan,
  handleTelecomEnterAmount,
} from "./telecom-router.js";
import {
  startEducationFlow,
  handleSelectEducation,
  handleSelectEducationPlan,
  handleEnterJambProfile,
  handleConfirmJambProfile,
} from "./education-router.js";
import {
  startGiftCardFlow,
  handleSelectGiftCardBrand,
  handleSelectGiftCardPlan,
} from "./giftcard-router.js";
import {
  startShipFlow,
  handleShipSelectSize,
  handleShipEnterPickup,
  handleShipEnterDropoff,
  handleShipReviewQuote,
} from "./logistics-router.js";
import { handleRiderAwaitLocation, tryHandleRiderKeyword } from "./rider-router.js";
import {
  startFlightFlow,
  handleFlightSelectRoute,
  handleFlightEnterDate,
  handleFlightSelectOffer,
  handleFlightEnterPassenger,
  handleFlightReviewQuote,
} from "./flight-router.js";
import {
  startSellAirtimeFlow,
  handleSelectSellTelco,
  handleEnterSellAmount,
  handleSelectSellPayout,
  handleAwaitingAirtimeTransfer,
} from "./airtime-sell-router.js";
import {
  startCollectFlow,
  handleCollectAmount,
  createCollectInvoiceFromAmount,
} from "./collection-router.js";
import {
  startCryptoFlow,
  handleCryptoSelectNetwork,
  handleCryptoEnterAmount,
  handleCryptoConfirm,
} from "./crypto-router.js";
import { handleAdminCommand } from "./admin-commands.js";
import {
  formatAddressLine,
  getUserLanguage,
  inputMatchesIntent,
  LANGUAGES,
  meterAction,
  parseLanguageCode,
  syncLanguageFromMessage,
  t,
  type Language,
} from "../i18n/index.js";
import { MENU_ACTIONS, AMOUNT_BUTTON_PREFIX, DISCO_LIST_PREFIX, LANG_PREFIX } from "./states.js";
import { tryFlowSwitch } from "./flow-switch.js";
import { sendHelpGuide, withNavigationHint } from "./navigation.js";
import { sendMainMenuToUser, sendSupportMenu, routeMenuAction } from "./menu.js";
import { needsOnboarding, handleOnboarding, startOnboarding, tryHandleBusinessAccountAction, provisionBusinessAfterSignup } from "./onboarding.js";
import { applyAccountTypeFromMessage, ensurePersonalAccount, isBusinessAccount } from "../services/account-type.js";
import { touchSessionActivity } from "./navigation-idle.js";
import { sendSpendingSummaryToUser } from "../services/spending-display.js";
import { handleBudgetCoach } from "./budget-coach-router.js";
import {
  handleBudgetConfirm,
  handleBudgetEnterAmount,
  handleBudgetEnterIncome,
  handleBudgetMenu,
  handleBudgetSelectTier,
  startBudgetFlow,
} from "./budget-router.js";
import { canFundWallet } from "../services/kyc.js";
import { startKycFlow, handleKycEnterBvn, handleKycConfirmDob, handleKycConfirmIdentity, handleKycSelectBank, handleKycEnterAccount } from "./kyc-router.js";
import {
  createSupermarketTransaction,
  demoPaymentUrl,
  finalizePaidSupermarketOrder,
  isDemoPaymentAvailable,
} from "../services/supermarket.js";
import {
  startSupermarketFlow,
  handleSupermarketMenu,
  handleSupermarketBrowse,
  handleSupermarketSearch,
  handleSupermarketViewCart,
} from "./supermarket-router.js";
import { sendDiscoList } from "./electricity-chat.js";
import {
  handleElectricityFlowReply,
  startElectricityFlowWithWhatsAppFlow,
} from "./electricity-flow.js";
import { isElectricityFlowEnabled } from "../config/env.js";

const MARKETING_OPT_OUT_PHRASES = [
  "stop promos",
  "stop promotions",
  "stop reminders",
  "stop nudge",
  "unsubscribe",
];

function isMarketingOptOut(text: string): boolean {
  const normalized = text.toLowerCase().trim();
  return MARKETING_OPT_OUT_PHRASES.some((phrase) => normalized.includes(phrase));
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function langOf(user: User): Language {
  return getUserLanguage(user);
}

export { sendMainMenuToUser, sendSupportMenu } from "./menu.js";

export async function sendLanguageList(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(phone, t(lang, "selectLanguage"), t(lang, "changeLanguage"), [
    {
      title: t(lang, "changeLanguage"),
      rows: Object.values(LANGUAGES).map((l) => ({
        id: `${LANG_PREFIX}${l.code}`,
        title: l.nativeName.slice(0, 24),
        description: l.name,
      })),
    },
  ]);
}

export async function sendServicesMenu(phone: string, user: User) {
  await sendMainMenuToUser(phone, user);
}

export { startKycFlow } from "./kyc-router.js";

async function sendMainMenu(phone: string, user: User) {
  await sendMainMenuToUser(phone, user);
}

export async function sendMoreOptionsMenu(phone: string, user: User) {
  await sendMainMenuToUser(phone, user);
}

export async function startElectricityFlow(phone: string, user: User, sessionId: string) {
  if (isElectricityFlowEnabled()) {
    await startElectricityFlowWithWhatsAppFlow(phone, user, sessionId);
    return;
  }
  await updateSession(sessionId, {
    state: ConversationState.SELECT_DISCO,
    context: { productType: "electricity" },
  });
  await sendDiscoList(phone, user);
}

async function handleIdle(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
) {
  const lang = langOf(user);
  const input = getInput(msg);

  const riderHandled = await tryHandleRiderKeyword(phone, user, sessionId, msg);
  if (riderHandled) return;

  if (await tryHandleBusinessAccountAction(phone, user, input, sessionId)) {
    return;
  }

  if (inputMatchesIntent(input.toLowerCase(), "open_business")) {
    const { promptOpenBusinessAccount } = await import("./onboarding.js");
    await promptOpenBusinessAccount(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.CANCEL || inputMatchesIntent(input.toLowerCase(), "cancel")) {
    await resetSession(sessionId);
    await sendText(phone, t(lang, "cancelled"));
    await sendMainMenu(phone, user);
    return;
  }

  const handled = await routeMenuAction(phone, user, sessionId, input, {
    startSellAirtimeFlow,
    startCollectFlow,
    startCryptoFlow,
    startAirtimeFlow,
    startDataFlow,
    startEducationFlow,
    startGiftCardFlow,
    startShipFlow,
    startFlightFlow,
    startSupermarketFlow,
    startElectricityFlow,
    startKycFlow,
    handleFundWallet,
    sendHistory,
    sendSpendingSummary: sendSpendingSummaryToUser,
    startBudgetFlow,
    sendHelpGuide,
    sendLanguageList,
    sendMainMenu,
    sendSupportMenu,
    sendText,
    balanceMessage: (l, balance) => t(l, "balanceMessage", { balance }),
  });
  if (handled) return;

  await sendMainMenu(phone, user);
}

async function handleSelectDisco(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    await sendMainMenu(phone, user);
    return;
  }

  if (!input.startsWith(DISCO_LIST_PREFIX)) {
    const ai = ruleBasedInterpret(input, ConversationState.SELECT_DISCO, getContext({ context: {} }));
    if (ai.discoId) {
      const syntheticMsg: InboundMessage = {
        ...msg,
        type: "interactive",
        listId: `${DISCO_LIST_PREFIX}${ai.discoId}`,
        text: undefined,
      };
      await handleSelectDisco(phone, user, sessionId, syntheticMsg);
      return;
    }
    await sendText(phone, withNavigationHint(lang, t(lang, "selectDiscoHint")));
    await sendDiscoList(phone, user);
    return;
  }

  const discoId = input.slice(DISCO_LIST_PREFIX.length);
  const disco = getDiscoById(discoId);
  if (!disco) {
    await sendText(phone, withNavigationHint(lang, t(lang, "invalidDisco")));
    await sendDiscoList(phone, user);
    return;
  }

  const context: SessionContext = {
    discoId: disco.id,
    serviceId: disco.serviceId,
    discoName: disco.name,
  };

  await updateSession(sessionId, {
    state: ConversationState.SELECT_METER_TYPE,
    context,
  });

  await sendButtons(
    phone,
    `*${disco.name}*\n\n${t(lang, "meterTypePrompt")}`,
    [
      { id: MENU_ACTIONS.METER_PREPAID, title: t(lang, "prepaid") },
      { id: MENU_ACTIONS.METER_POSTPAID, title: t(lang, "postpaid") },
      { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
    ]
  );
}

async function handleSelectMeterType(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    await sendMainMenu(phone, user);
    return;
  }

  let meterType: "prepaid" | "postpaid" | null = null;
  if (input === MENU_ACTIONS.METER_PREPAID) meterType = "prepaid";
  if (input === MENU_ACTIONS.METER_POSTPAID) meterType = "postpaid";

  if (!meterType) {
    await sendText(phone, withNavigationHint(lang, t(lang, "selectPrepaidPostpaid")));
    await sendMeterTypePrompt(phone, user, context.discoName ?? "");
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.ENTER_METER,
    context: { ...context, meterType },
  });

  await sendText(
    phone,
    t(lang, "enterMeter", {
      meterType: t(lang, meterType),
      disco: context.discoName ?? "",
    })
  );
}

async function handleEnterMeter(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    await sendMainMenu(phone, user);
    return;
  }

  const meterNumber = input.replace(/\s/g, "");
  if (meterNumber.length < 6) {
    await sendText(phone, withNavigationHint(lang, t(lang, "invalidMeter")));
    return;
  }

  await sendText(phone, t(lang, "verifyingMeter"));

  const verification = await billProvider.verifyMeter({
    serviceId: context.serviceId!,
    meterNumber,
    meterType: context.meterType!,
  });

  if (!verification.success) {
    await sendText(
      phone,
      withNavigationHint(lang, verification.error ?? t(lang, "meterVerificationFailed"))
    );
    await sendText(phone, t(lang, "enterMeterAgain"));
    return;
  }

  const updatedContext: SessionContext = {
    ...context,
    meterNumber,
    customerName: verification.customerName,
    customerAddress: verification.customerAddress,
  };

  await updateSession(sessionId, {
    state: ConversationState.CONFIRM_METER,
    context: updatedContext,
  });

  await sendButtons(
    phone,
    t(lang, "meterVerified", {
      name: verification.customerName ?? "N/A",
      disco: context.discoName ?? "",
      meter: meterNumber,
      type: t(lang, context.meterType!),
      address: formatAddressLine(lang, verification.customerAddress),
    }),
    [
      { id: MENU_ACTIONS.CONFIRM_METER, title: t(lang, "yesContinue") },
      { id: MENU_ACTIONS.REENTER_METER, title: t(lang, "reenterMeter") },
      { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
    ]
  );
}

async function handleConfirmMeter(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    await sendMainMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.REENTER_METER) {
    await updateSession(sessionId, {
      state: ConversationState.ENTER_METER,
      context,
    });
    await sendText(
      phone,
      t(lang, "enterMeter", {
        meterType: t(lang, context.meterType!),
        disco: context.discoName ?? "",
      })
    );
    return;
  }

  if (input !== MENU_ACTIONS.CONFIRM_METER) {
    await sendText(phone, withNavigationHint(lang, t(lang, "confirmOrReenter")));
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.ENTER_AMOUNT,
    context,
  });

  await sendAmountPrompt(phone, user, context.meterType ?? "prepaid");
}

async function handleEnterAmount(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  if (context.productType === "airtime") {
    await handleTelecomEnterAmount(phone, user, sessionId, msg, context);
    return;
  }

  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    await sendMainMenu(phone, user);
    return;
  }

  let amountKobo: number | null = null;

  if (input.startsWith(AMOUNT_BUTTON_PREFIX)) {
    const val = input.slice(AMOUNT_BUTTON_PREFIX.length);
    if (val === "custom") {
      await sendText(phone, t(lang, "customAmount") + " (min ₦100):");
      return;
    }
    amountKobo = parseAmountToKobo(val);
  } else {
    amountKobo = parseAmountToKobo(input);
  }

  if (!amountKobo || amountKobo < 10_000) {
    await sendText(phone, withNavigationHint(lang, t(lang, "minimumAmount")));
    return;
  }

  await showReviewOrder(phone, user, sessionId, { ...context, amountKobo });
}

export async function sendMeterTypePrompt(phone: string, user: User, discoName: string) {
  const lang = langOf(user);
  await sendButtons(phone, `*${discoName}*\n\n${t(lang, "meterTypePrompt")}`, [
    { id: MENU_ACTIONS.METER_PREPAID, title: t(lang, "prepaid") },
    { id: MENU_ACTIONS.METER_POSTPAID, title: t(lang, "postpaid") },
    { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
  ]);
}

export async function sendAmountPrompt(phone: string, user: User, meterType: string) {
  const lang = langOf(user);
  const action = meterAction(lang, meterType as "prepaid" | "postpaid");
  await sendButtons(phone, t(lang, "enterAmount", { action }), [
    { id: `${AMOUNT_BUTTON_PREFIX}1000`, title: "₦1,000" },
    { id: `${AMOUNT_BUTTON_PREFIX}2000`, title: "₦2,000" },
    { id: `${AMOUNT_BUTTON_PREFIX}5000`, title: "₦5,000" },
  ]);
  await sendButtons(phone, t(lang, "orChoose"), [
    { id: `${AMOUNT_BUTTON_PREFIX}10000`, title: "₦10,000" },
    { id: `${AMOUNT_BUTTON_PREFIX}custom`, title: t(lang, "customAmount") },
    { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
  ]);
}

export async function advanceToReviewOrder(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext
) {
  const lang = langOf(user);
  await sendText(
    phone,
    t(lang, "allSetOrder", {
      disco: context.discoName ?? "",
      meter: context.meterNumber ?? "",
      customer: context.customerName ?? "",
      amount: formatNaira(context.amountKobo!),
    })
  );
  await showReviewOrder(phone, user, sessionId, context);
}

async function handleReviewOrder(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    await resetSession(sessionId);
    await sendMainMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.FUND_WALLET) {
    await handleFundWallet(phone, user, sessionId, context);
    return;
  }

  if (input === MENU_ACTIONS.PAY_WALLET || input === MENU_ACTIONS.PAY_HOUSEHOLD) {
    const fromHouse = input === MENU_ACTIONS.PAY_HOUSEHOLD;
    const amount = context.amountKobo ?? 0;

    let householdId: string | undefined;
    let householdName: string | undefined;
    if (fromHouse) {
      if (!isHouseholdBillProduct(context.productType)) {
        await sendText(phone, t(lang, "choosePayment"));
        return;
      }
      const membership = await getUserHouseholdMembership(user.id);
      if (!membership || membership.household.walletBalanceKobo < amount) {
        await sendText(phone, t(lang, "insufficientBalance"));
        await showReviewOrder(phone, user, sessionId, context);
        return;
      }
      householdId = membership.householdId;
      householdName = membership.household.name;
    } else if (user.walletBalanceKobo < amount) {
      await sendText(phone, t(lang, "insufficientBalance"));
      await showReviewOrder(phone, user, sessionId, context);
      return;
    }

    const reference = generateReference(context.productType === "supermarket" ? "SM" : "IW");
    const vtpassRequestId = generateVtpassRequestId();

    if (context.productType === "supermarket") {
      await createSupermarketTransaction({
        userId: user.id,
        reference,
        amountKobo: context.amountKobo!,
        vtpassRequestId,
        status: TransactionStatus.PROCESSING,
      });

      const deducted = await deductWallet(user.id, context.amountKobo!);
      if (!deducted) {
        await prisma.transaction.update({
          where: { reference },
          data: { status: TransactionStatus.FAILED },
        });
        await sendText(phone, t(lang, "paymentFailed"));
        return;
      }

      await updateSession(sessionId, {
        state: ConversationState.PROCESSING,
        context: { ...context, pendingTransactionRef: reference },
      });

      await sendText(phone, t(lang, "processing"));
      await finalizePaidSupermarketOrder(reference, phone);
      await resetSession(sessionId);
      const updatedUser = await getOrCreateUser(phone);
      await sendMainMenu(phone, updatedUser);
      return;
    }

    const txType = transactionTypeFromContext(context);
    const metadata = {
      ...buildOrderMetadata(context),
      paidFrom: fromHouse ? "household" : "personal",
      ...(fromHouse && householdId
        ? { householdId, householdName: householdName ?? "" }
        : {}),
    };

    const tx = await prisma.transaction.create({
      data: {
        userId: user.id,
        reference,
        type: txType,
        status: TransactionStatus.PROCESSING,
        amountKobo: context.amountKobo!,
        vtpassRequestId,
        metadata,
      },
    });

    const deducted = fromHouse && householdId
      ? await deductHouseholdWallet(householdId, context.amountKobo!)
      : await deductWallet(user.id, context.amountKobo!);
    if (!deducted) {
      await prisma.transaction.update({
        where: { id: tx.id },
        data: { status: TransactionStatus.FAILED },
      });
      await sendText(phone, t(lang, "paymentFailed"));
      return;
    }

    await updateSession(sessionId, {
      state: ConversationState.PROCESSING,
      context: { ...context, pendingTransactionRef: reference },
    });

    await sendText(phone, t(lang, "processing"));
    await fulfillOrder(user.id, phone, reference, txType);
    const { formatBudgetExpenseLogged } = await import("../services/budget.js");
    const expenseNote = await formatBudgetExpenseLogged(
      user.id,
      context.productType,
      context.amountKobo ?? 0,
      lang
    );
    if (expenseNote) {
      await sendText(phone, expenseNote);
    }

    if (fromHouse && householdId) {
      const membership = await getUserHouseholdMembership(user.id);
      const category = context.productType ?? "electricity";
      for (const member of membership?.household.members ?? []) {
        if (member.userId === user.id) continue;
        try {
          await sendText(
            member.user.phone,
            t(getUserLanguage(member.user), "householdWalletPaidPartner", {
              payer: contributorLabel(user),
              amount: formatNaira(context.amountKobo ?? 0),
              category,
              name: householdName ?? membership?.household.name ?? "family",
            })
          );
        } catch {
          /* best-effort */
        }
      }
    }

    await resetSession(sessionId);

    const updatedUser = await getOrCreateUser(phone);
    await sendMainMenu(phone, updatedUser);
    return;
  }

  if (input === MENU_ACTIONS.PAY_LINK) {
    await initiatePaymentLink(phone, user, sessionId, context);
    return;
  }

  if (input === MENU_ACTIONS.PAY_TRANSFER) {
    await initiateTransferPayment(phone, user, sessionId, context);
    return;
  }

  await sendText(phone, t(lang, "choosePayment"));
}

async function initiatePaymentLink(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext
) {
  const lang = langOf(user);
  const reference = generateReference(context.productType === "supermarket" ? "SM" : "IW");
  const vtpassRequestId = generateVtpassRequestId();

  if (context.productType === "supermarket") {
    await createSupermarketTransaction({
      userId: user.id,
      reference,
      amountKobo: context.amountKobo!,
      vtpassRequestId,
      status: TransactionStatus.AWAITING_PAYMENT,
    });

    if (isDemoPaymentAvailable()) {
      const url = demoPaymentUrl(reference);
      await updateSession(sessionId, {
        state: ConversationState.FUND_WALLET,
        context: { ...context, pendingTransactionRef: reference, paymentMethod: "link" },
      });
      await sendText(phone, t(lang, "supermarketDemoPay", { url }));
      return;
    }

    try {
      const init = await initializeRoutedCheckout({
        reference,
        useCase: "bill_checkout",
        email: phoneToEmail(phone),
        amountKobo: context.amountKobo!,
        metadata: { type: paystackMetadataType(context), phone },
        customerName: user.displayName ?? user.kycFirstName ?? "iwulo User",
      });

      await updateSession(sessionId, {
        state: ConversationState.FUND_WALLET,
        context: {
          ...context,
          pendingTransactionRef: reference,
          paymentMethod: "link",
        },
      });

      await deliverContactlessCheckout(
        phone,
        lang,
        context.amountKobo!,
        reference,
        init.checkoutUrl
      );
    } catch (err) {
      console.error("Supermarket payment link init failed:", err);
      await sendText(phone, t(lang, "paymentFailed"));
    }
    return;
  }

  const txType = transactionTypeFromContext(context);
  const metadata = buildOrderMetadata(context);

  await prisma.transaction.create({
    data: {
      userId: user.id,
      reference,
      type: txType,
      status: TransactionStatus.AWAITING_PAYMENT,
      amountKobo: context.amountKobo!,
      vtpassRequestId,
      metadata,
    },
  });

  try {
    const init = await initializeRoutedCheckout({
      reference,
      useCase: "bill_checkout",
      email: phoneToEmail(phone),
      amountKobo: context.amountKobo!,
      metadata: { type: paystackMetadataType(context), phone },
      customerName: user.displayName ?? user.kycFirstName ?? "iwulo User",
    });

    await updateSession(sessionId, {
      state: ConversationState.FUND_WALLET,
      context: {
        ...context,
        pendingTransactionRef: reference,
        paymentMethod: "link",
      },
    });

    await deliverPaymentLink(
      phone,
      lang,
      context.amountKobo!,
      reference,
      init.checkoutUrl
    );
  } catch (err) {
    console.error("Payment link init failed:", err);
    await prisma.transaction.updateMany({
      where: {
        reference,
        status: TransactionStatus.AWAITING_PAYMENT,
      },
      data: { status: TransactionStatus.FAILED },
    });
    await sendText(phone, t(lang, "paymentFailed"));
    await showReviewOrder(phone, user, sessionId, context);
  }
}

/** Used by feature routers (e.g. logistics) that collect payment via Paystack link. */
export const initiatePaymentLinkForContext = initiatePaymentLink;

async function initiateTransferPayment(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext
) {
  const lang = langOf(user);
  const reference = generateReference("IW");
  const vtpassRequestId = generateVtpassRequestId();
  const txType = transactionTypeFromContext(context);
  const metadata = buildOrderMetadata(context);

  await prisma.transaction.create({
    data: {
      userId: user.id,
      reference,
      type: txType,
      status: TransactionStatus.AWAITING_PAYMENT,
      amountKobo: context.amountKobo!,
      vtpassRequestId,
      metadata,
    },
  });

  try {
    const charge = await initializeRoutedBankTransfer({
      reference,
      useCase: "bill_checkout",
      email: phoneToEmail(phone),
      amountKobo: context.amountKobo!,
      metadata: { type: paystackMetadataType(context), phone },
      customerName: user.displayName ?? user.kycFirstName ?? "Iwulo User",
    });

    await updateSession(sessionId, {
      state: ConversationState.FUND_WALLET,
      context: {
        ...context,
        pendingTransactionRef: reference,
        paymentAccountNumber: charge.accountNumber,
        paymentBankName: charge.bankName,
        paymentMethod: "transfer",
      },
    });

    await sendText(
      phone,
      `${t(lang, "payTransferTitle", { amount: formatNaira(context.amountKobo!) })}\n\n${t(lang, "payTransferBody", {
        bank: charge.bankName || "Bank transfer",
        account: charge.accountNumber,
        ref: reference,
      })}`
    );
  } catch (err) {
    console.error("Transfer payment init failed:", err);
    await prisma.transaction.updateMany({
      where: {
        reference,
        status: TransactionStatus.AWAITING_PAYMENT,
      },
      data: { status: TransactionStatus.FAILED },
    });
    await sendText(phone, t(lang, "paymentFailed"));
    await showReviewOrder(phone, user, sessionId, context);
  }
}

export async function handleFundWalletFlow(
  phone: string,
  user: User,
  sessionId: string,
  savedContext?: SessionContext
) {
  const lang = langOf(user);
  user = await ensurePersonalAccount(user);

  if (!canFundWallet(user)) {
    await sendText(phone, t(lang, "kycRequiredForWallet"));
    await sendButtons(phone, t(lang, "navigationPrompt"), [
      { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
      { id: MENU_ACTIONS.SERVICES, title: t(lang, "servicesOptions") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return;
  }

  if (!user.dvaAccountNumber) {
    await sendText(phone, t(lang, "settingUpWallet"));
    try {
      user = await assignWalletFundingAccount(phone, user, savedContext?.kycBvn);
    } catch (err) {
      if (err instanceof Error && err.message === "MONNIFY_BVN_REQUIRED") {
        await updateSession(sessionId, {
          state: ConversationState.FUND_WALLET,
          context: { ...(savedContext ?? {}), awaitingMonnifyBvn: true },
        });
        await sendText(phone, t(lang, "kycEnterBvn"));
        return;
      }
      console.error("DVA assignment failed:", err);
      await sendText(phone, t(lang, "walletSetupFailed"));
      return;
    }
  }

  if (savedContext) {
    await updateSession(sessionId, {
      state: ConversationState.FUND_WALLET,
      context: savedContext,
    });
  } else {
    await updateSession(sessionId, {
      state: ConversationState.FUND_WALLET,
      context: {},
    });
  }

  await sendText(
    phone,
    `${t(lang, "fundWalletTitle")}\n\n${t(lang, "fundWalletBody", {
      bank: user.dvaBankName ?? "",
      account: user.dvaAccountNumber ?? "",
    })}`
  );
}

async function handleFundWallet(
  phone: string,
  user: User,
  sessionId: string,
  savedContext?: SessionContext
) {
  await handleFundWalletFlow(phone, user, sessionId, savedContext);
}

export async function sendHistoryToUser(phone: string, user: User) {
  const lang = langOf(user);
  const transactions = await prisma.transaction.findMany({
    where: {
      userId: user.id,
      type: {
        in: [
          TransactionType.ELECTRICITY,
          TransactionType.AIRTIME,
          TransactionType.DATA,
          TransactionType.EDUCATION,
          TransactionType.GIFT_CARD,
          TransactionType.HOUSEHOLD_CONTRIBUTE,
          TransactionType.AIRTIME_SELL,
        ],
      },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  if (transactions.length === 0) {
    await sendText(phone, t(lang, "noTransactions"));
    return;
  }

  const lines = transactions.map((tx) => {
    const meta = tx.metadata as Record<string, string>;
    const date = tx.createdAt.toLocaleDateString("en-NG");
    const status = tx.status;
    const tokenInfo = tx.token ? `\n   Token: ${tx.token}` : "";
    const label =
      meta.telcoName ??
      meta.discoName ??
      meta.giftCardBrandName ??
      meta.educationExamName ??
      meta.householdName ??
      (tx.type === TransactionType.HOUSEHOLD_CONTRIBUTE
        ? "House wallet"
        : tx.type === TransactionType.AIRTIME_SELL
        ? "Sell Airtime"
        : tx.type === TransactionType.GIFT_CARD
          ? "Gift Card"
          : tx.type === TransactionType.AIRTIME
            ? "Airtime"
            : tx.type === TransactionType.DATA
              ? "Data"
              : tx.type === TransactionType.EDUCATION
                ? "Exam PIN"
                : "Electricity");
    return `• ${date} — ${label} — ${formatNaira(tx.amountKobo)} — ${status}${tokenInfo}`;
  });

  await sendText(phone, t(lang, "recentTransactions", { lines: lines.join("\n\n") }));
}

async function sendHistory(phone: string, user: User) {
  await sendHistoryToUser(phone, user);
}

export async function routeMessage(msg: InboundMessage): Promise<void> {
  const phone = msg.from;

  if (await handleAdminCommand(msg)) return;

  let user = await getOrCreateUser(phone, msg.profileName);
  if (msg.profileName) {
    await syncUserDisplayName(user.id, msg.profileName);
    user = await getOrCreateUser(phone);
  }
  await touchUserInbound(user.id);
  user = await getOrCreateUser(phone);

  if (msg.type === "text" && msg.text?.trim()) {
    const beforeType = user.accountType;
    user = await applyAccountTypeFromMessage(user, msg.text.trim());
    if (
      !needsOnboarding(user) &&
      isBusinessAccount(user) &&
      beforeType !== AccountType.BUSINESS
    ) {
      user = await provisionBusinessAfterSignup(phone, user);
    }
  }

  if (msg.type === "text" && msg.text && isMarketingOptOut(msg.text)) {
    const lang = langOf(user);
    await setMarketingOptOut(user.id, true);
    await sendText(phone, t(lang, "marketingOptOutConfirm"));
    return;
  }

  let session = await getSession(user.id);
  await touchSessionActivity(session.id, getContext(session));
  session = await getSession(user.id);
  const rawInput = getInput(msg);

  const { tryHandleVoiceConfirmation } = await import("./voice-router.js");
  if (await tryHandleVoiceConfirmation(msg, user, session)) return;

  session = await getSession(user.id);

  const { tryHandlePersonalExpense } = await import("./personal-expense-router.js");
  if (await tryHandlePersonalExpense(msg, user)) return;

  const { tryHandleForwardedExpense } = await import("./household-expense-router.js");
  if (await tryHandleForwardedExpense(msg, user)) return;

  session = await getSession(user.id);

  if (msg.nfmReplyJson) {
    const handled = await handleElectricityFlowReply(phone, user, session.id, msg);
    if (handled) return;
  }

  // Explicit language pick from list
  if (rawInput.startsWith(LANG_PREFIX)) {
    const code = parseLanguageCode(rawInput);
    if (code) {
      user = (await syncLanguageFromMessage(phone, user, rawInput, { notify: true })).user;
      if (needsOnboarding(user)) {
        const ctx = getContext(session);
        const step = ctx.onboardingStep ?? 1;
        if (session.state !== ConversationState.ONBOARDING) {
          await startOnboarding(phone, user, session.id, ctx);
        } else {
          await handleOnboarding(phone, user, session.id, rawInput, step);
        }
      } else {
        await sendMainMenu(phone, user);
      }
      return;
    }
  }

  if (needsOnboarding(user)) {
    const ctx = getContext(session);
    const step = ctx.onboardingStep ?? 1;
    if (session.state !== ConversationState.ONBOARDING) {
      await startOnboarding(phone, user, session.id, ctx);
    } else {
      await handleOnboarding(phone, user, session.id, rawInput, step);
    }
    return;
  }

  if (session.state !== ConversationState.IDLE && session.state !== ConversationState.PROCESSING) {
    const switched = await tryFlowSwitch(msg, user, session);
    if (switched) return;
  }

  // Instant auto-switch from how the customer writes (silent — no interruption)
  if (msg.type === "text" && msg.text?.trim()) {
    user = (await syncLanguageFromMessage(phone, user, msg.text.trim())).user;
  }

  if (msg.type === "text" && msg.text?.trim()) {
    const { tryAiNavigation } = await import("./ai-router.js");
    const handled = await tryAiNavigation(msg, user, session);
    if (handled) return;
    user = await getOrCreateUser(phone);
    session = await getSession(user.id);
  }

  const context = getContext(session);
  const lang = langOf(user);

  try {
    switch (session.state) {
      case ConversationState.ONBOARDING: {
        const step = context.onboardingStep ?? 1;
        const updated = await handleOnboarding(phone, user, session.id, rawInput, step);
        if (updated) user = updated;
        break;
      }
      case ConversationState.IDLE:
        await handleIdle(phone, user, session.id, msg);
        break;
      case ConversationState.COLLECT_ENTER_AMOUNT:
        await handleCollectAmount(phone, user, session.id, msg, context);
        break;
      case ConversationState.COLLECT_CAMPAIGN_NAME:
      case ConversationState.COLLECT_CAMPAIGN_AMOUNT_MODE:
      case ConversationState.COLLECT_CAMPAIGN_AMOUNT:
      case ConversationState.COLLECT_CAMPAIGN_TARGET:
      case ConversationState.COLLECT_CAMPAIGN_FREQUENCY: {
        const collect = await import("./collection-router.js");
        await collect.handleBusinessCollectSetupState(
          phone,
          user,
          session.id,
          session.state,
          msg,
          context
        );
        break;
      }
      case ConversationState.CIRCLE_ENTER_NAME:
      case ConversationState.CIRCLE_ENTER_AMOUNT:
      case ConversationState.CIRCLE_ENTER_TARGET:
      case ConversationState.CIRCLE_ENTER_FREQUENCY:
      case ConversationState.CIRCLE_ENTER_INVITE: {
        const circles = await import("./circles-router.js");
        await circles.handleCircleSetupState(
          phone,
          user,
          session.id,
          session.state,
          msg,
          context
        );
        break;
      }
      case ConversationState.BUDGET_MENU:
        await handleBudgetMenu(phone, user, session.id, msg);
        break;
      case ConversationState.BUDGET_SELECT_TIER:
        await handleBudgetSelectTier(phone, user, session.id, msg);
        break;
      case ConversationState.BUDGET_ENTER_INCOME:
        await handleBudgetEnterIncome(phone, user, session.id, msg, context);
        break;
      case ConversationState.BUDGET_ENTER_AMOUNT:
        await handleBudgetEnterAmount(phone, user, session.id, msg, context);
        break;
      case ConversationState.BUDGET_CONFIRM:
        await handleBudgetConfirm(phone, user, session.id, msg, context);
        break;
      case ConversationState.BUDGET_COACH:
        await handleBudgetCoach(phone, user, session.id, msg, context);
        break;
      case ConversationState.BUDGET_HOUSEHOLD_NAME: {
        const household = await import("./household-budget-router.js");
        await household.handleHouseholdName(phone, user, session.id, msg, getContext(session));
        break;
      }
      case ConversationState.BUDGET_HOUSEHOLD_JOIN: {
        const household = await import("./household-budget-router.js");
        await household.handleHouseholdJoin(phone, user, session.id, msg);
        break;
      }
      case ConversationState.HOUSEHOLD_CONTRIBUTE_AMOUNT: {
        const household = await import("./household-budget-router.js");
        await household.handleContributeAmount(phone, user, session.id, msg);
        break;
      }
      case ConversationState.HOUSEHOLD_BILL_LABEL: {
        const bills = await import("./household-bills-router.js");
        await bills.handleBillLabel(phone, user, session.id, msg, context);
        break;
      }
      case ConversationState.HOUSEHOLD_BILL_DUE_DAY: {
        const bills = await import("./household-bills-router.js");
        await bills.handleBillDueDay(phone, user, session.id, msg, context);
        break;
      }
      case ConversationState.HOUSEHOLD_BILL_ASSIGN: {
        const bills = await import("./household-bills-router.js");
        const pick = getInput(msg);
        if (pick.startsWith(MENU_ACTIONS.HOUSEHOLD_BILL_ASSIGN_PREFIX)) {
          await bills.handleBillAssignPick(phone, user, session.id, pick);
        } else if (pick === MENU_ACTIONS.CANCEL || pick === MENU_ACTIONS.BACK_TO_MENU) {
          await resetSession(session.id);
          await sendMainMenu(phone, user);
        } else {
          await bills.handleBillDueDay(phone, user, session.id, msg, context);
        }
        break;
      }
      case ConversationState.HOUSEHOLD_EXPENSE_REVIEW:
      case ConversationState.HOUSEHOLD_EXPENSE_EDIT_AMOUNT:
      case ConversationState.HOUSEHOLD_EXPENSE_EDIT_CATEGORY: {
        if (context.personalExpenseId) {
          const expense = await import("./personal-expense-router.js");
          await expense.handlePersonalExpenseState(phone, user, session.id, msg);
        } else {
          const expense = await import("./household-expense-router.js");
          await expense.handleHouseholdExpenseState(phone, user, session.id, msg);
        }
        break;
      }
      case ConversationState.CRYPTO_SELECT_NETWORK:
        await handleCryptoSelectNetwork(phone, user, session.id, msg, context);
        break;
      case ConversationState.CRYPTO_ENTER_AMOUNT:
        await handleCryptoEnterAmount(phone, user, session.id, msg, context);
        break;
      case ConversationState.CRYPTO_CONFIRM:
        await handleCryptoConfirm(phone, user, session.id, msg, context);
        break;
      case ConversationState.SELECT_DISCO:
        await handleSelectDisco(phone, user, session.id, msg);
        break;
      case ConversationState.SELECT_METER_TYPE:
        await handleSelectMeterType(phone, user, session.id, msg, context);
        break;
      case ConversationState.ENTER_METER:
        await handleEnterMeter(phone, user, session.id, msg, context);
        break;
      case ConversationState.CONFIRM_METER:
        await handleConfirmMeter(phone, user, session.id, msg, context);
        break;
      case ConversationState.SELECT_TELCO:
        await handleSelectTelco(phone, user, session.id, msg, context);
        break;
      case ConversationState.ENTER_RECIPIENT_PHONE:
        await handleEnterRecipientPhone(phone, user, session.id, msg, context);
        break;
      case ConversationState.SELECT_DATA_PLAN:
        await handleSelectDataPlan(phone, user, session.id, msg, context);
        break;
      case ConversationState.SELECT_EDUCATION:
        await handleSelectEducation(phone, user, session.id, msg, context);
        break;
      case ConversationState.SELECT_EDUCATION_PLAN:
        await handleSelectEducationPlan(phone, user, session.id, msg, context);
        break;
      case ConversationState.SELECT_GIFT_CARD_BRAND:
        await handleSelectGiftCardBrand(phone, user, session.id, msg, context);
        break;
      case ConversationState.SELECT_GIFT_CARD_PLAN:
        await handleSelectGiftCardPlan(phone, user, session.id, msg, context);
        break;
      case ConversationState.SHIP_SELECT_SIZE:
        await handleShipSelectSize(phone, user, session.id, msg, context);
        break;
      case ConversationState.SHIP_ENTER_PICKUP:
        await handleShipEnterPickup(phone, user, session.id, msg, context);
        break;
      case ConversationState.SHIP_ENTER_DROPOFF:
        await handleShipEnterDropoff(phone, user, session.id, msg, context);
        break;
      case ConversationState.SHIP_REVIEW_QUOTE:
        await handleShipReviewQuote(phone, user, session.id, msg, context);
        break;
      case ConversationState.FLIGHT_SELECT_ROUTE:
        await handleFlightSelectRoute(phone, user, session.id, msg, context);
        break;
      case ConversationState.FLIGHT_ENTER_DATE:
        await handleFlightEnterDate(phone, user, session.id, msg, context);
        break;
      case ConversationState.FLIGHT_SELECT_OFFER:
        await handleFlightSelectOffer(phone, user, session.id, msg, context);
        break;
      case ConversationState.FLIGHT_ENTER_PASSENGER:
        await handleFlightEnterPassenger(phone, user, session.id, msg, context);
        break;
      case ConversationState.FLIGHT_REVIEW_QUOTE:
        await handleFlightReviewQuote(phone, user, session.id, msg, context);
        break;
      case ConversationState.ENTER_JAMB_PROFILE:
        await handleEnterJambProfile(phone, user, session.id, msg, context);
        break;
      case ConversationState.CONFIRM_JAMB_PROFILE:
        await handleConfirmJambProfile(phone, user, session.id, msg, context);
        break;
      case ConversationState.SELECT_SELL_TELCO:
        await handleSelectSellTelco(phone, user, session.id, msg, context);
        break;
      case ConversationState.ENTER_SELL_AMOUNT:
        await handleEnterSellAmount(phone, user, session.id, msg, context);
        break;
      case ConversationState.SELECT_SELL_PAYOUT:
        await handleSelectSellPayout(phone, user, session.id, msg, context);
        break;
      case ConversationState.AWAITING_AIRTIME_TRANSFER:
        await handleAwaitingAirtimeTransfer(phone, user, session.id, msg, context);
        break;
      case ConversationState.ENTER_AMOUNT:
        await handleEnterAmount(phone, user, session.id, msg, context);
        break;
      case ConversationState.REVIEW_ORDER:
        await handleReviewOrder(phone, user, session.id, msg, context);
        break;
      case ConversationState.FUND_WALLET:
        if (context.awaitingMonnifyBvn) {
          const bvnInput = getInput(msg).replace(/\D/g, "");
          if (!isValidBvn(bvnInput)) {
            await sendText(phone, t(lang, "kycInvalidBvn"));
            break;
          }
          try {
            user = await assignWalletFundingAccount(phone, user, bvnInput);
            const nextContext = { ...context, awaitingMonnifyBvn: undefined };
            await updateSession(session.id, {
              state: ConversationState.FUND_WALLET,
              context: nextContext,
            });
            await sendText(
              phone,
              `${t(lang, "fundWalletTitle")}\n\n${t(lang, "fundWalletBody", {
                bank: user.dvaBankName ?? "",
                account: user.dvaAccountNumber ?? "",
              })}`
            );
          } catch (err) {
            console.error("Monnify DVA assignment failed:", err);
            await sendText(phone, t(lang, "walletSetupFailed"));
          }
          break;
        }
        await sendText(phone, t(lang, "waitingTransfer"));
        if (getInput(msg) === MENU_ACTIONS.CANCEL) {
          await resetSession(session.id);
          await sendMainMenu(phone, user);
        }
        break;
      case ConversationState.KYC_ENTER_BVN:
        await handleKycEnterBvn(phone, user, session.id, msg, context);
        break;
      case ConversationState.KYC_CONFIRM_DOB:
        await handleKycConfirmDob(phone, user, session.id, msg, context);
        break;
      case ConversationState.KYC_CONFIRM_IDENTITY:
        await handleKycConfirmIdentity(phone, user, session.id, msg, context);
        break;
      case ConversationState.KYC_SELECT_BANK:
        await handleKycSelectBank(phone, user, session.id, msg, context);
        break;
      case ConversationState.KYC_ENTER_ACCOUNT:
        await handleKycEnterAccount(phone, user, session.id, msg, context);
        break;
      case ConversationState.SUPERMARKET_MENU:
        await handleSupermarketMenu(phone, user, session.id, msg, context);
        break;
      case ConversationState.SUPERMARKET_BROWSE:
        await handleSupermarketBrowse(phone, user, session.id, msg, context);
        break;
      case ConversationState.SUPERMARKET_SEARCH:
        await handleSupermarketSearch(phone, user, session.id, msg, context);
        break;
      case ConversationState.SUPERMARKET_VIEW_CART:
        await handleSupermarketViewCart(phone, user, session.id, msg, context);
        break;
      case ConversationState.RIDER_AWAIT_LOCATION:
        await handleRiderAwaitLocation(phone, user, session.id, msg);
        break;
      case ConversationState.PROCESSING:
        await sendText(phone, t(lang, "orderProcessing"));
        break;
      default:
        await resetSession(session.id);
        await sendMainMenu(phone, user);
    }
  } catch (err) {
    console.error("Error routing message:", err);
    await sendText(phone, t(lang, "errorGeneric"));
  }
}
