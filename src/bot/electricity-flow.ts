import { ConversationState, type User } from "@prisma/client";
import { getDiscoById, type MeterType, type SessionContext } from "../constants/discos.js";
import { updateSession } from "../db/session.js";
import { billProvider } from "../services/vtpass.js";
import { env, isElectricityFlowEnabled } from "../config/env.js";
import { sendFlow, sendText, type InboundMessage } from "../services/whatsapp.js";
import { parseAmountToKobo } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { showReviewOrder } from "./order-review.js";
import { sendDiscoList } from "./electricity-chat.js";

export interface ElectricityFlowPayload {
  disco_id: string;
  meter_type: string;
  meter_number: string;
  amount_preset?: string;
  amount_custom?: string;
}

function langOf(user: User): Language {
  return getUserLanguage(user);
}

export function parseElectricityFlowResponse(responseJson: string): ElectricityFlowPayload | null {
  try {
    const raw = JSON.parse(responseJson) as Record<string, unknown>;
    const disco_id = String(raw.disco_id ?? "").trim();
    const meter_type = String(raw.meter_type ?? "").trim();
    const meter_number = String(raw.meter_number ?? "").replace(/\s/g, "");
    if (!disco_id || !meter_type || !meter_number) return null;
    return {
      disco_id,
      meter_type,
      meter_number,
      amount_preset: raw.amount_preset != null ? String(raw.amount_preset).trim() : "",
      amount_custom: raw.amount_custom != null ? String(raw.amount_custom).trim() : "",
    };
  } catch {
    return null;
  }
}

function resolveAmountKobo(payload: ElectricityFlowPayload): number | null {
  const custom = payload.amount_custom?.replace(/[₦,\s]/g, "") ?? "";
  if (custom) {
    return parseAmountToKobo(custom);
  }
  const preset = payload.amount_preset?.replace(/[₦,\s]/g, "") ?? "";
  if (preset) {
    return parseAmountToKobo(preset);
  }
  return null;
}

export async function sendElectricityFlowMessage(
  phone: string,
  user: User,
  sessionId: string
): Promise<boolean> {
  const lang = langOf(user);
  const flowId = env.WHATSAPP_ELECTRICITY_FLOW_ID?.trim();
  if (!flowId) return false;

  try {
    await sendFlow(phone, {
      flowId,
      flowToken: sessionId,
      cta: t(lang, "electricityFlowCta"),
      header: t(lang, "electricityFlowHeader"),
      body: t(lang, "electricityFlowBody"),
      footer: t(lang, "electricityFlowFooter"),
      screen: "SELECT_DISCO",
    });
    return true;
  } catch (err) {
    console.error("Failed to send electricity WhatsApp Flow:", err);
    return false;
  }
}

export async function startElectricityFlowWithWhatsAppFlow(
  phone: string,
  user: User,
  sessionId: string
): Promise<void> {
  await updateSession(sessionId, {
    state: ConversationState.IDLE,
    context: { productType: "electricity" },
  });

  const sent = await sendElectricityFlowMessage(phone, user, sessionId);
  if (!sent) {
    await updateSession(sessionId, {
      state: ConversationState.SELECT_DISCO,
      context: { productType: "electricity" },
    });
    await sendDiscoList(phone, user);
  }
}

export async function handleElectricityFlowReply(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage
): Promise<boolean> {
  if (!msg.nfmReplyJson) return false;

  const lang = langOf(user);
  const payload = parseElectricityFlowResponse(msg.nfmReplyJson);
  if (!payload) {
    await sendText(phone, t(lang, "electricityFlowInvalid"));
    return true;
  }

  const disco = getDiscoById(payload.disco_id);
  if (!disco) {
    await sendText(phone, t(lang, "invalidDisco"));
    return true;
  }

  const meterType =
    payload.meter_type === "prepaid" || payload.meter_type === "postpaid"
      ? (payload.meter_type as MeterType)
      : null;
  if (!meterType) {
    await sendText(phone, t(lang, "selectPrepaidPostpaid"));
    return true;
  }

  const meterNumber = payload.meter_number.replace(/\s/g, "");
  if (meterNumber.length < 6) {
    await sendText(phone, t(lang, "invalidMeter"));
    return true;
  }

  const amountKobo = resolveAmountKobo(payload);
  if (!amountKobo || amountKobo < 10_000) {
    await sendText(phone, t(lang, "minimumAmount"));
    return true;
  }

  await sendText(phone, t(lang, "verifyingMeter"));

  const verification = await billProvider.verifyMeter({
    serviceId: disco.serviceId,
    meterNumber,
    meterType,
  });

  if (!verification.success) {
    await sendText(phone, verification.error ?? t(lang, "meterVerificationFailed"));
    if (isElectricityFlowEnabled()) {
      await sendElectricityFlowMessage(phone, user, sessionId);
    } else {
      await sendDiscoList(phone, user);
    }
    return true;
  }

  const context: SessionContext = {
    productType: "electricity",
    discoId: disco.id,
    serviceId: disco.serviceId,
    discoName: disco.name,
    meterType,
    meterNumber,
    customerName: verification.customerName,
    customerAddress: verification.customerAddress,
    amountKobo,
  };

  await showReviewOrder(phone, user, sessionId, context);
  return true;
}
