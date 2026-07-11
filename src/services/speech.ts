import { createHash } from "crypto";
import { env } from "../config/env.js";
import type { Language } from "../i18n/types.js";

export interface TranscriptionResult {
  text: string;
  confidence?: number;
  provider: "gemini" | "openai";
}

const MIN_AUDIO_BYTES = 200;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

const TRANSCRIBE_PROMPT =
  "Transcribe this WhatsApp voice message. The speaker may use Nigerian English, Pidgin, Yoruba, Igbo, or Hausa. " +
  'Return JSON only: {"text":"transcript here","confidence":0.0-1.0}. ' +
  "confidence is how sure you are of the transcription. If silent or unintelligible, use empty text and low confidence.";

function whisperLanguageHint(language?: Language): string | undefined {
  if (!language || language === "pcm") return "en";
  if (language === "en" || language === "ha") return language;
  return undefined;
}

function parseGeminiTranscript(content?: string): TranscriptionResult | null {
  if (!content?.trim()) return null;

  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch?.[0] ?? content) as {
      text?: string;
      confidence?: number;
    };
    const text = (parsed.text ?? "").trim();
    const confidence =
      typeof parsed.confidence === "number"
        ? Math.min(1, Math.max(0, parsed.confidence))
        : text.length > 0
          ? 0.85
          : 0.2;
    return { text, confidence, provider: "gemini" };
  } catch {
    const text = content.trim();
    if (!text) return null;
    return { text, confidence: 0.75, provider: "gemini" };
  }
}

async function geminiTranscribe(
  audio: Buffer,
  mimeType: string,
  language?: Language
): Promise<TranscriptionResult | null> {
  if (!env.GEMINI_API_KEY) return null;

  const model = env.GEMINI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;
  const langNote = language ? ` Preferred language code: ${language}.` : "";

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: TRANSCRIBE_PROMPT + langNote },
              {
                inlineData: {
                  mimeType: mimeType || "audio/ogg",
                  data: audio.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      console.error("Gemini STT error:", res.status, await res.text());
      return null;
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
    return parseGeminiTranscript(content);
  } catch (err) {
    console.error("Gemini STT failed:", err);
    return null;
  }
}

async function whisperTranscribe(
  audio: Buffer,
  mimeType: string,
  language?: Language
): Promise<TranscriptionResult | null> {
  if (!env.OPENAI_API_KEY) return null;

  const form = new FormData();
  const blob = new Blob([audio], { type: mimeType || "audio/ogg" });
  form.append("file", blob, "voice.ogg");
  form.append("model", "whisper-1");
  form.append("response_format", "json");

  const langHint = whisperLanguageHint(language);
  if (langHint) form.append("language", langHint);

  try {
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: form,
    });

    if (!res.ok) {
      console.error("Whisper STT error:", res.status, await res.text());
      return null;
    }

    const data = (await res.json()) as { text?: string };
    const text = (data.text ?? "").trim();
    if (!text) return { text: "", confidence: 0.1, provider: "openai" };
    return { text, confidence: 0.8, provider: "openai" };
  } catch (err) {
    console.error("Whisper STT failed:", err);
    return null;
  }
}

async function runStt(
  audio: Buffer,
  opts: { language?: Language; mimeType?: string }
): Promise<TranscriptionResult | null> {
  const mimeType = opts.mimeType ?? "audio/ogg";
  const provider = env.VOICE_STT_PROVIDER;

  if (provider === "gemini") {
    return geminiTranscribe(audio, mimeType, opts.language);
  }
  if (provider === "openai") {
    return whisperTranscribe(audio, mimeType, opts.language);
  }

  if (env.GEMINI_API_KEY) {
    const result = await geminiTranscribe(audio, mimeType, opts.language);
    if (result?.text) return result;
  }
  if (env.OPENAI_API_KEY) {
    return whisperTranscribe(audio, mimeType, opts.language);
  }
  return null;
}

export function hashTranscript(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

export async function transcribeVoiceNote(
  audio: Buffer,
  opts: { language?: Language; mimeType?: string; durationSec?: number } = {}
): Promise<TranscriptionResult | null> {
  if (audio.length < MIN_AUDIO_BYTES) {
    return { text: "", confidence: 0, provider: "gemini" };
  }
  if (audio.length > MAX_AUDIO_BYTES) {
    return null;
  }
  if (opts.durationSec != null && opts.durationSec > env.VOICE_MAX_DURATION_SEC) {
    return null;
  }

  const started = Date.now();
  const result = await runStt(audio, opts);
  const durationMs = Date.now() - started;

  if (result) {
    console.log(
      JSON.stringify({
        event: "voice_transcribed",
        provider: result.provider,
        duration_ms: durationMs,
        char_count: result.text.length,
        transcript_hash: result.text ? hashTranscript(result.text) : null,
      })
    );
  }

  return result;
}
