import type { User } from "@prisma/client";
import { getOrCreateUser, setUserLanguage } from "../db/session.js";
import { LANGUAGES, type Language } from "./types.js";
import { getUserLanguage, t } from "./translate.js";
import { inferLanguageFromMessage, parseLanguageCode, resolveMessageLanguage } from "./detect.js";

export type LanguageSyncResult = {
  user: User;
  switched: boolean;
  previous?: Language;
  next?: Language;
};

/**
 * Instantly align user language with how they wrote their message.
 * Explicit list picks (lang_xx) always win. Free text uses content inference.
 */
export async function syncLanguageFromMessage(
  phone: string,
  user: User,
  text: string,
  options?: { notify?: boolean }
): Promise<LanguageSyncResult> {
  const current = getUserLanguage(user);
  const notify = options?.notify ?? false;

  const explicit = parseLanguageCode(text.trim());
  const inferred = explicit ?? resolveMessageLanguage(text, current);

  if (!inferred || inferred === current) {
    return { user, switched: false };
  }

  await setUserLanguage(user.id, inferred);
  const updated = await getOrCreateUser(phone);

  if (notify) {
    const { sendText } = await import("../services/whatsapp.js");
    await sendText(
      phone,
      t(inferred, "languageChanged", { language: LANGUAGES[inferred].nativeName })
    );
  }

  return {
    user: updated,
    switched: true,
    previous: current,
    next: inferred,
  };
}

/** Preview detection without persisting (for tests / debug). */
export function previewLanguage(text: string, current: Language = "en"): Language {
  return resolveMessageLanguage(text, current) ?? inferLanguageFromMessage(text) ?? current;
}
