import {
  ConversationState,
  TransactionStatus,
  TransactionType,
  type User,
} from "@prisma/client";
import { DISCOS, getDiscoById, type SessionContext } from "../constants/discos.js";
import { ruleBasedInterpret } from "../services/ai.js";
import { prisma } from "../db/client.js";
import {
  deductWallet,
  getContext,
  getOrCreateUser,
  getSession,
  resetSession,
  setMarketingOptOut,
  setUserDva,
  syncUserDisplayName,
  touchUserInbound,
  updateSession,
} from "../db/session.js";
import { billProvider } from "../services/vtpass.js";
import {
  assignDedicatedAccount,
  initializeBankTransferCharge,
  initializePaymentLink,
} from "../services/paystack.js";
import {
  sendButtons,
  sendList,
  sendText,
  type InboundMessage,
  type WhatsAppButton,
} from "../services/whatsapp.js";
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
import { firstNameFromProfile } from "../utils/greeting.js";
import { tryFlowSwitch } from "./flow-switch.js";
import { sendHelpGuide, withNavigationHint } from "./navigation.js";
import { touchSessionActivity } from "./navigation-idle.js";
import { sendSpendingSummaryToUser } from "../services/spending-display.js";
import { canFundWallet } from "../services/kyc.js";
import { isSupermarketEnabled } from "../config/env.js";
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
import { startKycFlow, handleKycEnterBvn, handleKycConfirmDob, handleKycConfirmIdentity, handleKycSelectBank, handleKycEnterAccount } from "./kyc-router.js";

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

function welcomeMessage(lang: Language, user: User): string {
  const balance = formatNaira(user.walletBalanceKobo);
  const name = firstNameFromProfile(user.displayName);
  const intro = name
    ? t(lang, "welcomePersonal", { name, balance })
    : t(lang, "welcomeGeneric", { balance });
  return `${intro}\n\n${t(lang, "whatWouldYouLike")}\n\n${t(lang, "tip")}`;
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function langOf(user: User): Language {
  return getUserLanguage(user);
}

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

export async function sendMainMenuToUser(phone: string, user: User) {
  const lang = langOf(user);
  await sendButtons(phone, welcomeMessage(lang, user), [
    { id: MENU_ACTIONS.SERVICES, title: t(lang, "servicesOptions") },
    { id: MENU_ACTIONS.MORE_OPTIONS, title: t(lang, "moreOptions") },
    { id: MENU_ACTIONS.SUPPORT, title: t(lang, "supportOptions") },
  ]);
  if (user.walletBalanceKobo === 0) {
    await sendText(phone, t(lang, "walletFirstHint"));
  }
}

export async function sendServicesMenu(phone: string, user: User) {
  const lang = langOf(user);
  const buttons: WhatsAppButton[] = [
    { id: MENU_ACTIONS.BUY_ELECTRICITY, title: t(lang, "buyElectricity") },
    { id: MENU_ACTIONS.BUY_AIRTIME, title: t(lang, "buyAirtime") },
    { id: MENU_ACTIONS.BUY_DATA, title: t(lang, "buyData") },
  ];
  if (isSupermarketEnabled()) {
    buttons.unshift({ id: MENU_ACTIONS.BUY_SUPERMARKET, title: t(lang, "buySupermarket") });
  }
  await sendButtons(phone, t(lang, "servicesMenu"), buttons.slice(0, 3));
  if (buttons.length > 3) {
    await sendButtons(phone, t(lang, "servicesMenu"), [buttons[3]!]);
  }
  await sendButtons(phone, t(lang, "backToMenu"), [
    { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
  ]);
}

export async function sendMoreOptionsMenu(phone: string, user: User) {
  const lang = langOf(user);
  await sendButtons(phone, t(lang, "moreOptionsMenu"), [
    { id: MENU_ACTIONS.CHECK_BALANCE, title: t(lang, "checkBalance") },
    { id: MENU_ACTIONS.MY_SPENDING, title: t(lang, "mySpending") },
    { id: MENU_ACTIONS.FUND_WALLET, title: t(lang, "fundWallet") },
  ]);
  await sendButtons(phone, t(lang, "menuExpandHint"), [
    { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
    { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
  ]);
}

export async function sendSupportMenu(phone: string, user: User) {
  const lang = langOf(user);
  await sendButtons(phone, t(lang, "supportMenu"), [
    { id: MENU_ACTIONS.HELP, title: t(lang, "help") },
    { id: MENU_ACTIONS.CHANGE_LANGUAGE, title: t(lang, "changeLanguage") },
    { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
  ]);
}

export async function startElectricityFlow(phone: string, user: User, sessionId: string) {
  await updateSession(sessionId, {
    state: ConversationState.SELECT_DISCO,
    context: { productType: "electricity" },
  });
  await sendDiscoList(phone, user);
}

export { startKycFlow } from "./kyc-router.js";

async function sendMainMenu(phone: string, user: User) {
  await sendMainMenuToUser(phone, user);
}

async function sendDiscoList(phone: string, user: User) {
  const lang = langOf(user);
  const sections = [
    {
      title: t(lang, "chooseDisco"),
      rows: DISCOS.map((d) => ({
        id: `${DISCO_LIST_PREFIX}${d.id}`,
        title: d.name.split(" (")[0].slice(0, 24),
        description: d.name.includes("(") ? d.name.match(/\(([^)]+)\)/)?.[1] : d.serviceId,
      })),
    },
  ];
  await sendList(phone, t(lang, "selectDisco"), t(lang, "chooseDisco"), sections);
}

async function handleIdle(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
) {
  const lang = langOf(user);
  const input = getInput(msg).toLowerCase();

  if (inputMatchesIntent(input, "main_menu")) {
    await sendMainMenu(phone, user);
    return;
  }

  if (
    input === MENU_ACTIONS.CHANGE_LANGUAGE ||
    inputMatchesIntent(input, "language")
  ) {
    await sendLanguageList(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.SERVICES || inputMatchesIntent(input, "services")) {
    await sendServicesMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.MORE_OPTIONS || inputMatchesIntent(input, "more")) {
    await sendMoreOptionsMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.SUPPORT || inputMatchesIntent(input, "support")) {
    await sendSupportMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.BACK_TO_MENU) {
    await sendMainMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.BUY_AIRTIME || inputMatchesIntent(input, "airtime")) {
    await startAirtimeFlow(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.BUY_DATA || inputMatchesIntent(input, "data")) {
    await startDataFlow(phone, user, sessionId);
    return;
  }

  if (
    input === MENU_ACTIONS.BUY_SUPERMARKET ||
    (isSupermarketEnabled() && (input === "shop" || input === "supermarket" || input === "grocery"))
  ) {
    await startSupermarketFlow(phone, user, sessionId);
    return;
  }

  if (
    input === MENU_ACTIONS.BUY_ELECTRICITY ||
    inputMatchesIntent(input, "buy")
  ) {
    await startElectricityFlow(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.CHECK_BALANCE || inputMatchesIntent(input, "balance")) {
    await sendText(
      phone,
      t(lang, "balanceMessage", { balance: formatNaira(user.walletBalanceKobo) })
    );
    await sendMainMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.FUND_WALLET || inputMatchesIntent(input, "fund")) {
    await handleFundWallet(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.HISTORY || inputMatchesIntent(input, "history")) {
    await sendHistory(phone, user);
    await sendMainMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.MY_SPENDING || inputMatchesIntent(input, "spending")) {
    await sendSpendingSummaryToUser(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.VERIFY_ACCOUNT || inputMatchesIntent(input, "verify")) {
    await startKycFlow(phone, user, sessionId);
    return;
  }

  if (input === MENU_ACTIONS.HELP || inputMatchesIntent(input, "help")) {
    await sendHelpGuide(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.CANCEL || inputMatchesIntent(input, "cancel")) {
    await resetSession(sessionId);
    await sendText(phone, t(lang, "cancelled"));
    await sendMainMenu(phone, user);
    return;
  }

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

  if (input === MENU_ACTIONS.PAY_WALLET) {
    if (user.walletBalanceKobo < (context.amountKobo ?? 0)) {
      await sendText(phone, t(lang, "insufficientBalance"));
      await showReviewOrder(phone, user, sessionId, context);
      return;
    }

    const reference = generateReference(context.productType === "supermarket" ? "SM" : "GP");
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
    const metadata = buildOrderMetadata(context);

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

    const deducted = await deductWallet(user.id, context.amountKobo!);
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
  const reference = generateReference(context.productType === "supermarket" ? "SM" : "GP");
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
      const init = await initializePaymentLink({
        email: phoneToEmail(phone),
        amountKobo: context.amountKobo!,
        reference,
        metadata: { type: paystackMetadataType(context), phone },
      });

      await updateSession(sessionId, {
        state: ConversationState.FUND_WALLET,
        context: {
          ...context,
          pendingTransactionRef: reference,
          paymentMethod: "link",
        },
      });

      await sendText(
        phone,
        `${t(lang, "payLinkTitle", { amount: formatNaira(context.amountKobo!) })}\n\n${t(lang, "payLinkBody", {
          url: init.authorization_url,
        })}`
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
    const init = await initializePaymentLink({
      email: phoneToEmail(phone),
      amountKobo: context.amountKobo!,
      reference,
      metadata: { type: paystackMetadataType(context), phone },
    });

    await updateSession(sessionId, {
      state: ConversationState.FUND_WALLET,
      context: {
        ...context,
        pendingTransactionRef: reference,
        paymentMethod: "link",
      },
    });

    await sendText(
      phone,
      `${t(lang, "payLinkTitle", { amount: formatNaira(context.amountKobo!) })}\n\n${t(lang, "payLinkBody", {
        url: init.authorization_url,
      })}`
    );
  } catch (err) {
    console.error("Payment link init failed, falling back to transfer:", err);
    await initiateTransferPayment(phone, user, sessionId, context, reference);
  }
}

async function initiateTransferPayment(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  existingReference?: string
) {
  const lang = langOf(user);
  const reference = existingReference ?? generateReference("GP");
  const vtpassRequestId = generateVtpassRequestId();

  const txType = transactionTypeFromContext(context);
  const metadata = buildOrderMetadata(context);

  if (!existingReference) {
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
  }

  const charge = await initializeBankTransferCharge({
    email: phoneToEmail(phone),
    amountKobo: context.amountKobo!,
    reference,
    metadata: { type: paystackMetadataType(context), phone },
  });

  await updateSession(sessionId, {
    state: ConversationState.FUND_WALLET,
      context: {
        ...context,
        pendingTransactionRef: reference,
        paymentAccountNumber: charge.account_number,
        paymentBankName: charge.bank?.name,
        paymentMethod: "transfer",
      },
  });

  await sendText(
    phone,
    `${t(lang, "payTransferTitle", { amount: formatNaira(context.amountKobo!) })}\n\n${t(lang, "payTransferBody", {
      bank: charge.bank?.name ?? "Paystack-Titan",
      account: charge.account_number,
      ref: reference,
    })}`
  );
}

export async function handleFundWalletFlow(
  phone: string,
  user: User,
  sessionId: string,
  savedContext?: SessionContext
) {
  const lang = langOf(user);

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
      const dva = await assignDedicatedAccount({ phone });
      await setUserDva(
        user.id,
        dva.account_number,
        dva.bank.name,
        dva.customer.customer_code
      );
      user = await getOrCreateUser(phone);
    } catch (err) {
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
      type: { in: [TransactionType.ELECTRICITY, TransactionType.AIRTIME, TransactionType.DATA] },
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
      (tx.type === TransactionType.AIRTIME
        ? "Airtime"
        : tx.type === TransactionType.DATA
          ? "Data"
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
  let user = await getOrCreateUser(phone, msg.profileName);
  if (msg.profileName) {
    await syncUserDisplayName(user.id, msg.profileName);
    user = await getOrCreateUser(phone);
  }
  await touchUserInbound(user.id);
  user = await getOrCreateUser(phone);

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

  // Explicit language pick from list
  if (rawInput.startsWith(LANG_PREFIX)) {
    const code = parseLanguageCode(rawInput);
    if (code) {
      user = (await syncLanguageFromMessage(phone, user, rawInput, { notify: true })).user;
      await sendMainMenu(phone, user);
      return;
    }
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
      case ConversationState.IDLE:
        await handleIdle(phone, user, session.id, msg);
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
      case ConversationState.ENTER_AMOUNT:
        await handleEnterAmount(phone, user, session.id, msg, context);
        break;
      case ConversationState.REVIEW_ORDER:
        await handleReviewOrder(phone, user, session.id, msg, context);
        break;
      case ConversationState.FUND_WALLET:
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
