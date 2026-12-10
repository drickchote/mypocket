import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { isValidDateKey } from "@/core/time";
import type { Language } from "@/i18n/language";
import { useI18n } from "@/i18n/useI18n";

type BaseProps = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type">;

/** Value emitted when the typed text does not form a valid date. */
export const INVALID_DATE = "invalid";

/** English uses month/day/year; Portuguese, day/month/year. */
function keyToText(key: string, lang: Language): string {
  if (!isValidDateKey(key)) return "";
  const [y, m, d] = key.split("-");
  return lang === "en" ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}

function textToKey(text: string, lang: Language): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return "";
  const [day, month] = lang === "en" ? [m[2], m[1]] : [m[1], m[2]];
  return `${m[3]}-${month}-${day}`;
}

function maskDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Date typed as dd/mm/yyyy (pt-BR) or mm/dd/yyyy (en). Emits `yyyy-MM-dd`, "" (empty) or INVALID_DATE.
 * WebKitGTK's native inputs follow the system locale (sometimes mm/dd and AM/PM).
 */
export function DateInput({
  value,
  onChange,
  ...props
}: BaseProps & { value: string; onChange: (key: string) => void }) {
  const { lang, t } = useI18n();
  const [text, setText] = useState(() => keyToText(value, lang));
  const [lastValue, setLastValue] = useState(value);
  const [lastLang, setLastLang] = useState(lang);
  // Value changed from outside (e.g. the clear button): sync the text during render.
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== INVALID_DATE) setText(keyToText(value, lang));
  }
  if (lang !== lastLang) {
    setLastLang(lang);
    if (value !== INVALID_DATE) setText(keyToText(value, lang));
  }

  return (
    <Input
      {...props}
      inputMode="numeric"
      placeholder={props.placeholder ?? t.format.datePlaceholder}
      value={text}
      onChange={(e) => {
        const masked = maskDate(e.target.value);
        setText(masked);
        let next: string;
        if (!masked) next = "";
        else {
          const key = textToKey(masked, lang);
          next = key && isValidDateKey(key) ? key : INVALID_DATE;
        }
        setLastValue(next);
        onChange(next);
      }}
    />
  );
}

function maskTime(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/** 24 h clock time (HH:MM). Emits the text; validate with `parseClock`. */
export function TimeInput({
  value,
  onChange,
  ...props
}: BaseProps & { value: string; onChange: (text: string) => void }) {
  return (
    <Input
      {...props}
      inputMode="numeric"
      placeholder={props.placeholder ?? "09:00"}
      value={value}
      onChange={(e) => onChange(maskTime(e.target.value))}
    />
  );
}
