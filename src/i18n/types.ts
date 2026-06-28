export const LANGUAGES = {
  en: { code: "en", name: "English", nativeName: "English" },
  yo: { code: "yo", name: "Yoruba", nativeName: "Yorùbá" },
  ig: { code: "ig", name: "Igbo", nativeName: "Igbo" },
  ha: { code: "ha", name: "Hausa", nativeName: "Hausa" },
  pcm: { code: "pcm", name: "Pidgin", nativeName: "Naija Pidgin" },
} as const;

export type Language = keyof typeof LANGUAGES;

export const DEFAULT_LANGUAGE: Language = "en";

export function isLanguage(value: string): value is Language {
  return value in LANGUAGES;
}

export function resolveLanguage(value: string | null | undefined): Language {
  if (value && isLanguage(value)) return value;
  return DEFAULT_LANGUAGE;
}
