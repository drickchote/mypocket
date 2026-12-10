import { useEffect, type ReactNode } from "react";
import { LanguageContext } from "./context";
import { setLanguage, type Language } from "./language";

/** Provides the window's language to `useI18n` and to the formatting helpers. */
export function I18nProvider({ language, children }: { language: Language; children: ReactNode }) {
  // Set before the children render, so the helpers in `src/lib` already format in this language.
  setLanguage(language);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>;
}
