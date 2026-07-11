import { ConversationState, KycStatus, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import type { PayoutDestination } from "../constants/payout-destination.js";
import { parsePayoutDestination } from "../constants/payout-destination.js";
import { resetSession, updateSession } from "../db/session.js";
import { isCryptoOfframpEnabled, isCryptoSpendBalanceEnabled } from "../config/env.js";
import {
  CRYPTO_MIN_USDT,
  canSellCrypto,
  createCryptoOfframp,
  getCryptoSellQuote,
} from "../services/crypto-offramp.js";
import type { QuidaxNetwork } from "../services/ramp/quidax.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { payoutDestinationLabel, sendPayoutDestinationList } from "./payout-ui.js";
import { stepHeader } from "./progress-ui.js";
import { CRYPTO_NETWORK_PREFIX, MENU_ACTIONS } from "./states.js";

const CRYPTO_STEPS = 4;

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function networkLabel(lang: Language, network: QuidaxNetwork): string {
  return network === "bep20" ? t(lang, "cryptoNetworkBep20") : t(lang, "cryptoNetworkTrc20");
}

function parseNetwork(input: string): QuidaxNetwork | null {
  if (input === `${CRYPTO_NETWORK_PREFIX}bep20`) return "bep20";
  if (input === `${CRYPTO_NETWORK_PREFIX}trc20`) return "trc20";
  return null;
}

function parseUsdtAmount(input: string): string | null {
  const cleaned = input.replace(/[,\s]/g, "").replace(/usdt/gi, "");
  const amount = parseFloat(cleaned);
  if (!Number.isFinite(amount) || amount < CRYPTO_MIN_USDT) return null;
  return amount.toString();
}

async function sendNetworkPrompt(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(
    phone,
    stepHeader(lang, "sellCrypto", 1, CRYPTO_STEPS) +
      "\n\n" +
      t(lang, "cryptoSelectNetwork"),
    t(lang, "chooseAmount"),
    [
      {
        title: t(lang, "cryptoSelectNetwork"),
        rows: [
          {
            id: `${CRYPTO_NETWORK_PREFIX}bep20`,
            title: t(lang, "cryptoNetworkBep20"),
            description: "BNB Smart Chain",
          },
          {
            id: `${CRYPTO_NETWORK_PREFIX}trc20`,
            title: t(lang, "cryptoNetworkTrc20"),
            description: "Tron",
          },
        ],
      },
    ]
  );
}

async function sendCryptoConfirm(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  fromAmount: string,
  network: QuidaxNetwork,
  payoutDestination: PayoutDestination
) {
  const lang = langOf(user);
  const quote = await getCryptoSellQuote(fromAmount, network);
  const expectedNgn = formatNaira(Math.round(parseFloat(quote.toAmount) * 100));
  const payoutLabel = payoutDestinationLabel(lang, payoutDestination);
  const bankLast4 = user.kycBankAccountLast4 ?? user.kycBankAccountNumber?.slice(-4) ?? "****";

  await updateSession(sessionId, {
    state: ConversationState.CRYPTO_CONFIRM,
    context: {
      ...context,
      cryptoFromAmount: fromAmount,
      cryptoExpectedNgn: quote.toAmount,
      cryptoPayoutDestination: payoutDestination,
      cryptoAwaitingPayout: false,
      cryptoStep: 4,
    },
  });

  const payoutDetail =
    payoutDestination === "bank"
      ? t(lang, "cryptoPayoutBankDetail", { bank: user.kycBankName ?? "bank", last4: bankLast4 })
      : t(lang, "cryptoPayoutSpendDetail");

  await sendButtons(
    phone,
    stepHeader(lang, "sellCrypto", 4, CRYPTO_STEPS) +
      "\n\n" +
      t(lang, "cryptoConfirmQuote", {
        amount: fromAmount,
        ngn: expectedNgn,
        network: networkLabel(lang, network),
        payout: payoutLabel,
        payoutDetail,
      }),
    [
      { id: MENU_ACTIONS.CRYPTO_CONFIRM_YES, title: t(lang, "yesContinue") },
      { id: MENU_ACTIONS.CRYPTO_CONFIRM_NO, title: t(lang, "cancel") },
    ]
  );
}

export async function startCryptoFlow(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);

  if (!isCryptoOfframpEnabled()) {
    await sendText(phone, t(lang, "cryptoOfframpDisabled"));
    return;
  }

  if (user.kycStatus !== KycStatus.BANK_VERIFIED || !canSellCrypto(user)) {
    await sendText(phone, t(lang, "cryptoKycRequired"));
    await sendButtons(phone, t(lang, "navigationPrompt"), [
      { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.CRYPTO_SELECT_NETWORK,
    context: {},
  });
  await sendNetworkPrompt(phone, user);
}

export async function handleCryptoSelectNetwork(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  const network = parseNetwork(input);
  if (!network) {
    await sendText(phone, t(lang, "cryptoInvalidNetwork"));
    await sendNetworkPrompt(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.CRYPTO_ENTER_AMOUNT,
    context: { ...context, cryptoNetwork: network, cryptoStep: 2 },
  });

  await sendText(
    phone,
    stepHeader(lang, "sellCrypto", 2, CRYPTO_STEPS) +
      "\n\n" +
      t(lang, "cryptoEnterAmount", {
        network: networkLabel(lang, network),
        min: String(CRYPTO_MIN_USDT),
      })
  );
}

export async function handleCryptoEnterAmount(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  const network = context.cryptoNetwork as QuidaxNetwork | undefined;
  if (!network) {
    await startCryptoFlow(phone, user, sessionId);
    return;
  }

  if (context.cryptoAwaitingPayout) {
    const destination = parsePayoutDestination(input);
    if (!destination) {
      await sendText(phone, t(lang, "airtimeSellChoosePayout"));
      return;
    }
    if (destination === "spend_balance" && !isCryptoSpendBalanceEnabled()) {
      await sendText(phone, t(lang, "cryptoSpendNotConfigured"));
      return;
    }
    const fromAmount = context.cryptoFromAmount as string | undefined;
    if (!fromAmount) {
      await startCryptoFlow(phone, user, sessionId);
      return;
    }
    await sendCryptoConfirm(phone, user, sessionId, context, fromAmount, network, destination);
    return;
  }

  const fromAmount = parseUsdtAmount(input);
  if (!fromAmount) {
    await sendText(phone, t(lang, "cryptoInvalidAmount", { min: String(CRYPTO_MIN_USDT) }));
    return;
  }

  try {
    const quote = await getCryptoSellQuote(fromAmount, network);
    const expectedNgn = formatNaira(Math.round(parseFloat(quote.toAmount) * 100));

    await updateSession(sessionId, {
      state: ConversationState.CRYPTO_ENTER_AMOUNT,
      context: {
        ...context,
        cryptoFromAmount: fromAmount,
        cryptoExpectedNgn: quote.toAmount,
        cryptoAwaitingPayout: true,
        cryptoStep: 3,
      },
    });

    const intro =
      stepHeader(lang, "sellCrypto", 3, CRYPTO_STEPS) +
      "\n\n" +
      t(lang, "cryptoPayoutIntro", {
        amount: fromAmount,
        ngn: expectedNgn,
        network: networkLabel(lang, network),
      });

    await sendPayoutDestinationList(phone, lang, {
      intro,
      includeSpendBalance: isCryptoSpendBalanceEnabled(),
    });
  } catch (err) {
    console.error("Crypto quote failed:", err);
    await sendText(phone, t(lang, "errorGeneric"));
  }
}

async function deliverDepositInstructions(
  phone: string,
  user: User,
  sessionId: string,
  network: QuidaxNetwork,
  fromAmount: string,
  payoutDestination: PayoutDestination
) {
  const lang = langOf(user);

  try {
    const session = await createCryptoOfframp(user, {
      network,
      fromAmount,
      payoutDestination,
    });

    const payoutLabel = payoutDestinationLabel(lang, payoutDestination);
    const bankLast4 = user.kycBankAccountLast4 ?? user.kycBankAccountNumber?.slice(-4) ?? "****";

    let body =
      t(lang, "cryptoDepositInstructions", {
        amount: session.fromAmount,
        network: networkLabel(lang, network),
        address: session.depositAddress,
        ngn: formatNaira(Math.round(parseFloat(session.expectedNgn) * 100)),
        payout: payoutLabel,
        payoutDetail:
          payoutDestination === "bank"
            ? t(lang, "cryptoPayoutBankDetail", {
                bank: session.payoutBankName ?? "bank",
                last4: session.payoutBankLast4 ?? bankLast4,
              })
            : t(lang, "cryptoPayoutSpendDetail"),
        ref: session.reference,
      });

    if (session.depositTag) {
      body += `\n\n${t(lang, "cryptoDepositTag", { tag: session.depositTag })}`;
    }

    await sendText(phone, body);
    await sendButtons(phone, t(lang, "cryptoDepositHint"), [
      { id: MENU_ACTIONS.BACK_TO_MENU, title: t(lang, "backToMenu") },
    ]);

    await resetSession(sessionId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "CRYPTO_KYC_REQUIRED") {
      await sendText(phone, t(lang, "cryptoKycRequired"));
      return;
    }
    if (message === "CRYPTO_MIN_AMOUNT") {
      await sendText(phone, t(lang, "cryptoInvalidAmount", { min: String(CRYPTO_MIN_USDT) }));
      return;
    }
    if (message === "CRYPTO_SPEND_NOT_CONFIGURED") {
      await sendText(phone, t(lang, "cryptoSpendNotConfigured"));
      return;
    }
    console.error("Crypto off-ramp failed:", err);
    await sendText(phone, t(lang, "errorGeneric"));
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
  }
}

export async function handleCryptoConfirm(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (
    input === MENU_ACTIONS.CANCEL ||
    input === MENU_ACTIONS.BACK_TO_MENU ||
    input === MENU_ACTIONS.CRYPTO_CONFIRM_NO
  ) {
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
    return;
  }

  if (input !== MENU_ACTIONS.CRYPTO_CONFIRM_YES) {
    await sendText(phone, t(lang, "cryptoTapConfirm"));
    return;
  }

  const network = context.cryptoNetwork as QuidaxNetwork | undefined;
  const fromAmount = context.cryptoFromAmount as string | undefined;
  const payoutDestination = (context.cryptoPayoutDestination ?? "bank") as PayoutDestination;
  if (!network || !fromAmount) {
    await startCryptoFlow(phone, user, sessionId);
    return;
  }

  await deliverDepositInstructions(phone, user, sessionId, network, fromAmount, payoutDestination);
}

export async function startCryptoFlowWithAmount(
  phone: string,
  user: User,
  sessionId: string,
  fromAmount: string,
  network: QuidaxNetwork = "trc20"
) {
  if (!isCryptoOfframpEnabled()) {
    await sendText(phone, t(langOf(user), "cryptoOfframpDisabled"));
    return;
  }

  if (!canSellCrypto(user)) {
    await startCryptoFlow(phone, user, sessionId);
    return;
  }

  const parsed = parseUsdtAmount(fromAmount);
  if (!parsed) {
    await updateSession(sessionId, {
      state: ConversationState.CRYPTO_ENTER_AMOUNT,
      context: { cryptoNetwork: network },
    });
    await sendText(phone, t(langOf(user), "cryptoInvalidAmount", { min: String(CRYPTO_MIN_USDT) }));
    return;
  }

  await deliverDepositInstructions(phone, user, sessionId, network, parsed, "bank");
}
