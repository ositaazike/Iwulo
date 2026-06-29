import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { env, isVoiceNotesEnabled } from "../config/env.js";
import { getContext, getOrCreateUser, getSession, updateSession } from "../db/session.js";
import { getUserLanguage, inputMatchesIntent, t, type Language } from "../i18n/index.js";
import { transcribeVoiceNote } from "../services/speech.js";
import {
  downloadMedia,
  sendButtons,
  sendText,
  type InboundMessage,
} from "../services/whatsapp.js";
import { MENU_ACTIONS } from "./states.js";

const LOW_CONFIDENCE_THRESHOLD = 0.65;

const DIGIT_HEAVY_STATES = new Set<ConversationState>([
  ConversationState.ENTER_METER,
  ConversationState.ENTER_AMOUNT,
  ConversationState.KYC_ENTER_BVN,
  ConversationState.KYC_ENTER_ACCOUNT,
  ConversationState.COLLECT_ENTER_AMOUNT,
  ConversationState.CRYPTO_ENTER_AMOUNT,
  ConversationState.ENTER_SELL_AMOUNT,
  ConversationState.ENTER_RECIPIENT_PHONE,
  ConversationState.ENTER_JAMB_PROFILE,
]);

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function isMoneyMovingText(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    inputMatchesIntent(lower, "buy") ||
    inputMatchesIntent(lower, "collect") ||
    inputMatchesIntent(lower, "fund") ||
    inputMatchesIntent(lower, "sell_crypto") ||
    inputMatchesIntent(lower, "sell_airtime") ||
    inputMatchesIntent(lower, "gift_card")
  );
}

function shouldConfirmTranscript(
  text: string,
  confidence: number | undefined,
  state: ConversationState
): boolean {
  if (env.VOICE_CONFIRM_LOW_CONFIDENCE && (confidence ?? 1) < LOW_CONFIDENCE_THRESHOLD) {
    return true;
  }
  if (DIGIT_HEAVY_STATES.has(state)) return true;
  if (state === ConversationState.IDLE && isMoneyMovingText(text)) return true;
  return false;
}

function digitHeavyLabel(state: ConversationState, lang: Language): string | null {
  switch (state) {
    case ConversationState.ENTER_METER:
      return t(lang, "meterLabel");
    case ConversationState.KYC_ENTER_BVN:
      return "BVN";
    case ConversationState.KYC_ENTER_ACCOUNT:
      return t(lang, "kycEnterAccount").split("\n")[0];
    case ConversationState.ENTER_AMOUNT:
    case ConversationState.COLLECT_ENTER_AMOUNT:
    case ConversationState.CRYPTO_ENTER_AMOUNT:
    case ConversationState.ENTER_SELL_AMOUNT:
      return t(lang, "amount");
    case ConversationState.ENTER_RECIPIENT_PHONE:
      return t(lang, "enterRecipientPhone").split("\n")[0];
    case ConversationState.ENTER_JAMB_PROFILE:
      return t(lang, "enterJambProfile").split("\n")[0];
    default:
      return null;
  }
}

async function promptVoiceConfirm(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  text: string,
  state: ConversationState,
  confidence?: number
): Promise<void> {
  const lang = langOf(user);
  const label = digitHeavyLabel(state, lang);

  await updateSession(sessionId, {
    context: {
      ...context,
      pendingVoiceText: text,
      awaitingVoiceConfirm: true,
    },
  });

  const heard = t(lang, "voiceHeard", { text });
  const body = label
    ? `${heard}\n\n${t(lang, "voiceConfirmDigit", { label, text })}`
    : `${heard}\n\n${t(lang, "voiceConfirmPrompt")}`;

  if (confidence != null && confidence < LOW_CONFIDENCE_THRESHOLD) {
    await sendText(phone, t(lang, "voiceLowConfidence"));
  }

  await sendButtons(phone, body, [
    { id: MENU_ACTIONS.VOICE_CONFIRM_YES, title: t(lang, "yesContinue") },
    { id: MENU_ACTIONS.VOICE_CONFIRM_NO, title: t(lang, "cancel") },
  ]);
}

export function buildTextFromVoice(
  msg: InboundMessage,
  text: string,
  confidence?: number
): InboundMessage {
  return {
    ...msg,
    type: "text",
    text,
    fromVoice: true,
    voiceConfidence: confidence,
    audioMediaId: undefined,
    audioMimeType: undefined,
    audioDurationSec: undefined,
  };
}

/** Handle pending yes/no after a voice confirmation prompt. Returns true if consumed. */
export async function tryHandleVoiceConfirmation(
  msg: InboundMessage,
  user: User,
  session: { id: string; state: ConversationState; context: unknown }
): Promise<boolean> {
  const context = getContext(session);
  if (!context.awaitingVoiceConfirm || !context.pendingVoiceText) return false;

  const input = msg.text ?? msg.buttonId ?? msg.listId ?? "";
  const lang = langOf(user);
  const phone = msg.from;

  if (input === MENU_ACTIONS.VOICE_CONFIRM_YES) {
    const text = context.pendingVoiceText;
    await updateSession(session.id, {
      context: {
        ...context,
        pendingVoiceText: undefined,
        awaitingVoiceConfirm: undefined,
      },
    });
    const { routeMessage } = await import("./router.js");
    await routeMessage(buildTextFromVoice(msg, text));
    return true;
  }

  if (input === MENU_ACTIONS.VOICE_CONFIRM_NO || input === MENU_ACTIONS.CANCEL) {
    await updateSession(session.id, {
      context: {
        ...context,
        pendingVoiceText: undefined,
        awaitingVoiceConfirm: undefined,
      },
    });
    await sendText(phone, t(lang, "voiceTryAgain"));
    return true;
  }

  await sendText(phone, t(lang, "voiceConfirmPrompt"));
  return true;
}

/** Transcribe inbound audio and route as synthetic text. Returns true if handled. */
export async function processVoiceMessage(msg: InboundMessage): Promise<boolean> {
  if (msg.type !== "audio" || !msg.audioMediaId) return false;

  const phone = msg.from;
  const user = await getOrCreateUser(phone, msg.profileName);
  const lang = langOf(user);
  const session = await getSession(user.id);
  const context = getContext(session);

  if (!isVoiceNotesEnabled()) {
    await sendText(phone, t(lang, "voiceDisabled"));
    return true;
  }

  if (msg.audioDurationSec != null && msg.audioDurationSec > env.VOICE_MAX_DURATION_SEC) {
    await sendText(phone, t(lang, "voiceTooLong", { max: env.VOICE_MAX_DURATION_SEC }));
    return true;
  }

  await sendText(phone, t(lang, "voiceProcessing"));

  let audio: Buffer | null = null;
  try {
    audio = await downloadMedia(msg.audioMediaId);
  } catch (err) {
    console.error("Voice note download failed:", err);
    await sendText(phone, t(lang, "voiceTranscriptionFailed"));
    return true;
  }

  try {
    const result = await transcribeVoiceNote(audio, {
      language: lang,
      mimeType: msg.audioMimeType,
      durationSec: msg.audioDurationSec,
    });

    audio = null;

    if (!result || !result.text.trim()) {
      await sendText(phone, t(lang, "voiceTranscriptionFailed"));
      return true;
    }

    const text = result.text.trim();
    const synthetic = buildTextFromVoice(msg, text, result.confidence);

    if (shouldConfirmTranscript(text, result.confidence, session.state)) {
      await promptVoiceConfirm(
        phone,
        user,
        session.id,
        context,
        text,
        session.state,
        result.confidence
      );
      return true;
    }

    const { routeMessage } = await import("./router.js");
    await routeMessage(synthetic);
    return true;
  } finally {
    audio = null;
  }
}
