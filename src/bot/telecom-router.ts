import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { TELECOM_NETWORKS, getTelcoById, normalizeNgPhone } from "../constants/telcos.js";
import { getContext, updateSession } from "../db/session.js";
import { billProvider } from "../services/vtpass.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira, parseAmountToKobo } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { withNavigationHint } from "./navigation.js";
import {
  DATA_PLAN_PREFIX,
  MENU_ACTIONS,
  TELCO_LIST_PREFIX,
  AMOUNT_BUTTON_PREFIX,
} from "./states.js";
import { showReviewOrder } from "./order-review.js";

async function goMainMenu(phone: string, user: User) {
  const { sendMainMenuToUser } = await import("./router.js");
  await sendMainMenuToUser(phone, user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function langOf(user: User): Language {
  return getUserLanguage(user);
}

export async function startAirtimeFlow(phone: string, user: User, sessionId: string) {
  await updateSession(sessionId, {
    state: ConversationState.SELECT_TELCO,
    context: { productType: "airtime" },
  });
  await sendTelcoList(phone, user, "airtime");
}

export async function startDataFlow(phone: string, user: User, sessionId: string) {
  await updateSession(sessionId, {
    state: ConversationState.SELECT_TELCO,
    context: { productType: "data" },
  });
  await sendTelcoList(phone, user, "data");
}

async function sendTelcoList(phone: string, user: User, product: "airtime" | "data") {
  const lang = langOf(user);
  const prompt =
    product === "airtime" ? t(lang, "selectTelcoAirtime") : t(lang, "selectTelcoData");
  await sendList(phone, prompt, t(lang, "chooseNetwork"), [
    {
      title: t(lang, "chooseNetwork"),
      rows: TELECOM_NETWORKS.map((n) => ({
        id: `${TELCO_LIST_PREFIX}${n.id}`,
        title: n.name,
        description: product === "airtime" ? "Airtime" : "Data bundle",
      })),
    },
  ]);
}

export async function handleSelectTelco(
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

  if (!input.startsWith(TELCO_LIST_PREFIX)) {
    await sendText(phone, withNavigationHint(lang, t(lang, "selectTelcoHint")));
    await sendTelcoList(phone, user, context.productType === "data" ? "data" : "airtime");
    return;
  }

  const telcoId = input.slice(TELCO_LIST_PREFIX.length);
  const telco = getTelcoById(telcoId);
  if (!telco) {
    await sendText(phone, withNavigationHint(lang, t(lang, "invalidTelco")));
    await sendTelcoList(phone, user, context.productType === "data" ? "data" : "airtime");
    return;
  }

  const serviceId =
    context.productType === "data" ? telco.dataServiceId : telco.airtimeServiceId;

  await updateSession(sessionId, {
    state: ConversationState.ENTER_RECIPIENT_PHONE,
    context: {
      ...context,
      telcoId: telco.id,
      telcoName: telco.name,
      serviceId,
    },
  });

  await sendButtons(phone, t(lang, "enterRecipientPhone"), [
    { id: MENU_ACTIONS.USE_MY_NUMBER, title: t(lang, "useMyNumber") },
    { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
  ]);
  await sendText(phone, t(lang, "enterRecipientPhoneHint"));
}

export async function handleEnterRecipientPhone(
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

  let recipient =
    input === MENU_ACTIONS.USE_MY_NUMBER ? phone : normalizeNgPhone(input);

  if (!recipient) {
    await sendText(phone, withNavigationHint(lang, t(lang, "invalidPhone")));
    return;
  }

  const updated: SessionContext = { ...context, recipientPhone: recipient };

  if (context.productType === "data") {
    await sendDataPlanList(phone, user, sessionId, updated);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.ENTER_AMOUNT,
    context: updated,
  });
  await sendAirtimeAmountPrompt(phone, user);
}

async function sendAirtimeAmountPrompt(phone: string, user: User) {
  const lang = langOf(user);
  await sendButtons(phone, t(lang, "enterAirtimeAmount"), [
    { id: `${AMOUNT_BUTTON_PREFIX}100`, title: "₦100" },
    { id: `${AMOUNT_BUTTON_PREFIX}200`, title: "₦200" },
    { id: `${AMOUNT_BUTTON_PREFIX}500`, title: "₦500" },
  ]);
  await sendButtons(phone, t(lang, "orChoose"), [
    { id: `${AMOUNT_BUTTON_PREFIX}1000`, title: "₦1,000" },
    { id: `${AMOUNT_BUTTON_PREFIX}2000`, title: "₦2,000" },
    { id: `${AMOUNT_BUTTON_PREFIX}custom`, title: t(lang, "customAmount") },
  ]);
}

async function sendDataPlanList(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext
) {
  const lang = langOf(user);
  await sendText(phone, t(lang, "loadingDataPlans"));

  let plans = await billProvider.getDataVariations(context.serviceId!);

  if (plans.length === 0) {
    plans = getFallbackDataPlans(context.telcoId!);
  }

  if (plans.length === 0) {
    await sendText(phone, t(lang, "dataPlansUnavailable"));
    const { resetSession } = await import("../db/session.js");
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.SELECT_DATA_PLAN,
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
    id: `${DATA_PLAN_PREFIX}${p.variationCode}|${Math.round(p.amountNaira * 100)}`,
    title: p.name.slice(0, 24),
    description: formatNaira(Math.round(p.amountNaira * 100)),
  }));

  await sendList(phone, t(lang, "selectDataPlan"), t(lang, "choosePlan"), [
    { title: context.telcoName ?? "Data", rows },
  ]);
}

function getFallbackDataPlans(telcoId: string) {
  const common = [
    { variationCode: `${telcoId}-1gb`, name: "1GB — 30 Days", amountNaira: 500 },
    { variationCode: `${telcoId}-2gb`, name: "2GB — 30 Days", amountNaira: 1000 },
    { variationCode: `${telcoId}-3gb`, name: "3GB — 30 Days", amountNaira: 1500 },
    { variationCode: `${telcoId}-5gb`, name: "5GB — 30 Days", amountNaira: 2500 },
  ];
  return common;
}

export async function handleSelectDataPlan(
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

  if (!input.startsWith(DATA_PLAN_PREFIX)) {
    await sendText(phone, withNavigationHint(lang, t(lang, "selectDataPlanHint")));
    await sendDataPlanList(phone, user, sessionId, context);
    return;
  }

  const payload = input.slice(DATA_PLAN_PREFIX.length);
  const pipeIdx = payload.lastIndexOf("|");
  const variationCode = pipeIdx >= 0 ? payload.slice(0, pipeIdx) : payload;
  const amountKobo = pipeIdx >= 0 ? parseInt(payload.slice(pipeIdx + 1), 10) : 0;

  const plan = context.dataPlans?.find((p) => p.variationCode === variationCode);

  if (!variationCode || !amountKobo) {
    await sendText(phone, withNavigationHint(lang, t(lang, "invalidDataPlan")));
    return;
  }

  const updated: SessionContext = {
    ...context,
    variationCode,
    amountKobo: plan?.amountKobo ?? amountKobo,
    planName: plan?.name ?? variationCode,
  };

  await showReviewOrder(phone, user, sessionId, updated);
}

export async function handleTelecomEnterAmount(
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

  let amountKobo: number | null = null;

  if (input.startsWith(AMOUNT_BUTTON_PREFIX)) {
    const val = input.slice(AMOUNT_BUTTON_PREFIX.length);
    if (val === "custom") {
      await sendText(phone, `${t(lang, "customAmount")} (min ₦100):`);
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
