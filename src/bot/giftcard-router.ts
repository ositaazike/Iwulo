import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { GIFT_CARD_BRANDS, getGiftCardBrandById } from "../constants/giftcards.js";
import { updateSession } from "../db/session.js";
import { billProvider } from "../services/vtpass.js";
import { sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { withNavigationHint } from "./navigation.js";
import { showReviewOrder } from "./order-review.js";
import { GIFT_CARD_BRAND_PREFIX, GIFT_CARD_PLAN_PREFIX, MENU_ACTIONS } from "./states.js";

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function langOf(user: User): Language {
  return getUserLanguage(user);
}

async function goMainMenu(phone: string, user: User) {
  const { sendMainMenuToUser } = await import("./router.js");
  await sendMainMenuToUser(phone, user);
}

async function discoverAvailableBrands(): Promise<typeof GIFT_CARD_BRANDS> {
  const available = [];
  for (const brand of GIFT_CARD_BRANDS) {
    const plans = await billProvider.getDataVariations(brand.serviceId);
    if (plans.length > 0) available.push(brand);
  }
  return available;
}

export async function startGiftCardFlow(phone: string, user: User, sessionId: string) {
  const lang = langOf(user);
  await sendText(phone, t(lang, "loadingGiftCardBrands"));

  const brands = await discoverAvailableBrands();
  if (brands.length === 0) {
    await sendText(phone, t(lang, "giftCardsUnavailable"));
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.SELECT_GIFT_CARD_BRAND,
    context: { productType: "gift_card" },
  });

  await sendList(phone, t(lang, "selectGiftCardBrand"), t(lang, "chooseGiftCard"), [
    {
      title: t(lang, "chooseGiftCard"),
      rows: brands.map((b) => ({
        id: `${GIFT_CARD_BRAND_PREFIX}${b.id}`,
        title: b.name.slice(0, 24),
        description: b.description.slice(0, 72),
      })),
    },
  ]);
}

export async function handleSelectGiftCardBrand(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    const { resetSession } = await import("../db/session.js");
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  if (!input.startsWith(GIFT_CARD_BRAND_PREFIX)) {
    await sendText(phone, withNavigationHint(lang, t(lang, "selectGiftCardBrandHint")));
    await startGiftCardFlow(phone, user, sessionId);
    return;
  }

  const brandId = input.slice(GIFT_CARD_BRAND_PREFIX.length);
  const brand = getGiftCardBrandById(brandId);
  if (!brand) {
    await sendText(phone, withNavigationHint(lang, t(lang, "invalidGiftCardBrand")));
    await startGiftCardFlow(phone, user, sessionId);
    return;
  }

  await sendGiftCardPlanList(phone, user, sessionId, {
    ...context,
    productType: "gift_card",
    giftCardBrandId: brand.id,
    giftCardBrandName: brand.name,
    serviceId: brand.serviceId,
  });
}

async function sendGiftCardPlanList(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext
) {
  const lang = langOf(user);
  await sendText(phone, t(lang, "loadingGiftCardPlans"));

  const plans = await billProvider.getDataVariations(context.serviceId!);
  if (plans.length === 0) {
    await sendText(phone, t(lang, "giftCardPlansUnavailable"));
    const { resetSession } = await import("../db/session.js");
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.SELECT_GIFT_CARD_PLAN,
    context: {
      ...context,
      dataPlans: plans.map((p) => ({
        variationCode: p.variationCode,
        name: p.name,
        amountKobo: Math.round(p.amountNaira * 100),
      })),
    },
  });

  const rows = plans.slice(0, 10).map((p) => ({
    id: `${GIFT_CARD_PLAN_PREFIX}${p.variationCode}|${Math.round(p.amountNaira * 100)}`,
    title: p.name.slice(0, 24),
    description: formatNaira(Math.round(p.amountNaira * 100)),
  }));

  await sendList(phone, t(lang, "selectGiftCardPlan"), t(lang, "chooseGiftCardPlan"), [
    { title: context.giftCardBrandName ?? "Gift card", rows },
  ]);
}

export async function handleSelectGiftCardPlan(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    const { resetSession } = await import("../db/session.js");
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  if (!input.startsWith(GIFT_CARD_PLAN_PREFIX)) {
    await sendText(phone, withNavigationHint(lang, t(lang, "selectGiftCardPlanHint")));
    await sendGiftCardPlanList(phone, user, sessionId, context);
    return;
  }

  const payload = input.slice(GIFT_CARD_PLAN_PREFIX.length);
  const pipeIdx = payload.lastIndexOf("|");
  const variationCode = pipeIdx >= 0 ? payload.slice(0, pipeIdx) : payload;
  const amountKobo = pipeIdx >= 0 ? parseInt(payload.slice(pipeIdx + 1), 10) : 0;

  const plan = context.dataPlans?.find((p) => p.variationCode === variationCode);
  if (!variationCode || !amountKobo) {
    await sendText(phone, withNavigationHint(lang, t(lang, "invalidGiftCardPlan")));
    return;
  }

  await showReviewOrder(phone, user, sessionId, {
    ...context,
    variationCode,
    amountKobo: plan?.amountKobo ?? amountKobo,
    planName: plan?.name ?? variationCode,
    quantity: 1,
  });
}
