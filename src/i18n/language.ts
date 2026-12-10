import { enUS, ptBR as ptBRLocale, type Locale } from "date-fns/locale";
import { en } from "./en";
import { ptBR, type Messages } from "./pt-BR";

export type Language = "pt-BR" | "en";

/** Languages offered in Preferences, each named in its own language. */
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: "pt-BR", label: "Português (Brasil)" },
  { value: "en", label: "English" },
];

const MESSAGES: Record<Language, Messages> = { "pt-BR": ptBR, en };

/** Locale for `Intl` (numbers and currency). */
const INTL_LOCALE: Record<Language, string> = { "pt-BR": "pt-BR", en: "en-US" };

const DATE_LOCALE: Record<Language, Locale> = { "pt-BR": ptBRLocale, en: enUS };

/** System language (`navigator.language`) mapped to a supported one: Portuguese → pt-BR, else English. */
export function detectLanguage(systemLanguage = typeof navigator === "undefined" ? "" : navigator.language): Language {
  return systemLanguage.toLowerCase().startsWith("pt") ? "pt-BR" : "en";
}

/** The saved preference, or the system language when nothing was chosen yet (null). */
export function resolveLanguage(saved: Language | null): Language {
  return saved ?? detectLanguage();
}

/**
 * Current language for code outside React (formatting helpers). Each window has its own JS
 * context; `I18nProvider` keeps this in sync with the preference while rendering.
 */
let current: Language = "pt-BR";

export function setLanguage(language: Language): void {
  current = language;
}

export function getLanguage(): Language {
  return current;
}

export function messages(language: Language = current): Messages {
  return MESSAGES[language];
}

export function intlLocale(language: Language = current): string {
  return INTL_LOCALE[language];
}

export function dateLocale(language: Language = current): Locale {
  return DATE_LOCALE[language];
}
