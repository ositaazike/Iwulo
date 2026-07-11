import { t, type Language } from "../i18n/index.js";
import type { MessageKey } from "../i18n/messages.js";

export function progressDots(current: number, total: number): string {
  const filled = Math.min(Math.max(current, 0), total);
  return "●".repeat(filled) + "○".repeat(Math.max(0, total - filled));
}

export function stepHeader(
  lang: Language,
  titleKey: MessageKey,
  step: number,
  total: number
): string {
  return `*${t(lang, titleKey)}*\nStep ${step} of ${total} · ${progressDots(step, total)}`;
}

export function withTrustFooter(lang: Language, body: string, footerKey: MessageKey = "trustFooter"): string {
  return `${body}\n\n_${t(lang, footerKey)}_`;
}
