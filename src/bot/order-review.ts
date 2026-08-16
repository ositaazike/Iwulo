import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { updateSession } from "../db/session.js";
import { formatBudgetOrderHint } from "../services/budget.js";
import { getUserHouseholdMembership } from "../services/household.js";
import { isHouseholdBillProduct } from "../services/household-wallet.js";
import { sendButtons } from "../services/whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { MENU_ACTIONS } from "./states.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function buildReviewText(lang: Language, context: SessionContext, balance: number): string {
  if (context.productType === "airtime") {
    return t(lang, "airtimeOrderSummary", {
      telco: context.telcoName ?? "",
      phone: context.recipientPhone ?? "",
      amount: formatNaira(context.amountKobo!),
      balance: formatNaira(balance),
    });
  }
  if (context.productType === "data") {
    return t(lang, "dataOrderSummary", {
      telco: context.telcoName ?? "",
      phone: context.recipientPhone ?? "",
      plan: context.planName ?? "",
      amount: formatNaira(context.amountKobo!),
      balance: formatNaira(balance),
    });
  }
  if (context.productType === "education") {
    const jambLine = context.jambProfileId
      ? `\nProfile ID: ${context.jambProfileId}`
      : "";
    return t(lang, "educationOrderSummary", {
      exam: context.educationExamName ?? "",
      plan: context.planName ?? "",
      amount: formatNaira(context.amountKobo!),
      balance: formatNaira(balance),
      jambLine,
    });
  }
  if (context.productType === "gift_card") {
    return t(lang, "giftCardOrderSummary", {
      brand: context.giftCardBrandName ?? "",
      plan: context.planName ?? "",
      amount: formatNaira(context.amountKobo!),
      balance: formatNaira(balance),
    });
  }
  if (context.productType === "supermarket") {
    return t(lang, "supermarketOrderSummary", {
      items: context.supermarketCartSummary ?? "",
      amount: formatNaira(context.amountKobo!),
      balance: formatNaira(balance),
    });
  }
  return t(lang, "orderSummary", {
    disco: context.discoName ?? "",
    meter: context.meterNumber ?? "",
    customer: context.customerName ?? "",
    type: context.meterType ? t(lang, context.meterType) : "",
    amount: formatNaira(context.amountKobo!),
    balance: formatNaira(balance),
  });
}

/** Supermarket / specialty flows keep link checkout; bills use wallet + transfer. */
function isLinkFirstCheckout(context: SessionContext): boolean {
  return context.productType === "supermarket";
}

export async function showReviewOrder(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext
) {
  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.REVIEW_ORDER,
    context,
  });

  const amount = context.amountKobo ?? 0;
  const canPayFromWallet = user.walletBalanceKobo >= amount;
  let reviewText = buildReviewText(lang, context, user.walletBalanceKobo);

  const budgetHint = await formatBudgetOrderHint(
    user.id,
    context.productType,
    amount,
    lang
  );
  if (budgetHint) {
    reviewText += `\n\n${budgetHint}`;
  }

  if (isLinkFirstCheckout(context)) {
    if (canPayFromWallet) {
      reviewText += t(lang, "canPayFromWallet");
      await sendButtons(phone, reviewText, [
        { id: MENU_ACTIONS.PAY_WALLET, title: t(lang, "payFromWallet") },
        { id: MENU_ACTIONS.PAY_LINK, title: t(lang, "payWithLink") },
        { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
      ]);
    } else {
      reviewText += t(lang, "insufficientWallet");
      await sendButtons(phone, reviewText, [
        { id: MENU_ACTIONS.PAY_LINK, title: t(lang, "payWithLink") },
        { id: MENU_ACTIONS.FUND_WALLET, title: t(lang, "fundWalletFirst") },
        { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
      ]);
    }
    return;
  }

  const membership = isHouseholdBillProduct(context.productType)
    ? await getUserHouseholdMembership(user.id)
    : null;
  const houseBalance = membership?.household.walletBalanceKobo ?? 0;
  const canPayFromHouse = Boolean(membership) && houseBalance >= amount && amount > 0;

  if (canPayFromHouse) {
    reviewText += t(lang, "canPayFromHouseWallet", { house: formatNaira(houseBalance) });
    if (canPayFromWallet) {
      await sendButtons(phone, reviewText, [
        { id: MENU_ACTIONS.PAY_HOUSEHOLD, title: t(lang, "payFromHouseWallet") },
        { id: MENU_ACTIONS.PAY_WALLET, title: t(lang, "payFromWallet") },
        { id: MENU_ACTIONS.PAY_TRANSFER, title: t(lang, "payViaTransfer") },
      ]);
    } else {
      await sendButtons(phone, reviewText, [
        { id: MENU_ACTIONS.PAY_HOUSEHOLD, title: t(lang, "payFromHouseWallet") },
        { id: MENU_ACTIONS.PAY_TRANSFER, title: t(lang, "payViaTransfer") },
        { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
      ]);
    }
    return;
  }

  if (membership) {
    reviewText += t(lang, "householdWalletShort", { house: formatNaira(houseBalance) });
  }

  if (canPayFromWallet) {
    reviewText += t(lang, "canPayFromWallet");
    await sendButtons(phone, reviewText, [
      { id: MENU_ACTIONS.PAY_WALLET, title: t(lang, "payFromWallet") },
      { id: MENU_ACTIONS.PAY_TRANSFER, title: t(lang, "payViaTransfer") },
      { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
    ]);
  } else {
    reviewText += t(lang, "insufficientWallet");
    await sendButtons(phone, reviewText, [
      { id: MENU_ACTIONS.PAY_TRANSFER, title: t(lang, "payViaTransfer") },
      { id: MENU_ACTIONS.PAY_LINK, title: t(lang, "payWithLink") },
      { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
    ]);
  }
}
