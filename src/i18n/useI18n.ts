import { useContext } from "react";
import { LanguageContext } from "./context";
import { intlLocale, messages, type Language } from "./language";
import type { Messages } from "./pt-BR";

/** UI text and locale of the current window. */
export function useI18n(): { lang: Language; t: Messages; locale: string } {
  const lang = useContext(LanguageContext);
  return { lang, t: messages(lang), locale: intlLocale(lang) };
}
