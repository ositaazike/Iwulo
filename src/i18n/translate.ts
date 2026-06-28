import type { User } from "@prisma/client";
import { catalogs, type MessageKey } from "./messages.js";
import { DEFAULT_LANGUAGE, isLanguage, type Language } from "./types.js";

export function getUserLanguage(user: Pick<User, "language">): Language {
  return isLanguage(user.language) ? user.language : DEFAULT_LANGUAGE;
}

export function t(
  lang: Language,
  key: MessageKey,
  vars?: Record<string, string | number | undefined>
): string {
  const catalog = catalogs[lang] ?? catalogs.en;
  let text = catalog[key] ?? catalogs.en[key] ?? key;

  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, value?.toString() ?? "");
    }
  }

  return text;
}
