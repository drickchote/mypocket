import { createContext } from "react";
import { detectLanguage, type Language } from "./language";

export const LanguageContext = createContext<Language>(detectLanguage());
