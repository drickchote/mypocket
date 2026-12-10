import { format } from "date-fns";
import { parseDateKey } from "@/core/time";
import type { Overlap } from "@/core/overlap";
import type { Currency, DateKey, Range } from "@/core/types";
import { dateLocale, getLanguage, intlLocale, messages } from "@/i18n/language";

// All helpers format in the current window language (see `I18nProvider`).

const moneyFormatters = new Map<string, Intl.NumberFormat>();

function moneyFormatter(currency: Currency, digits: number): Intl.NumberFormat {
  const locale = intlLocale();
  const key = `${locale}:${currency}:${digits}`;
  let f = moneyFormatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    moneyFormatters.set(key, f);
  }
  return f;
}

/** Cents → "US$ 1.234,56" (pt-BR) or "$1,234.56" (en). Rounding only happens here. */
export function formatMoney(cents: number, currency: Currency, digits = 2): string {
  return moneyFormatter(currency, digits).format(cents / 100);
}

/** Value in currency units (for NumberFlow), rounded to the cent. */
export function centsToUnits(cents: number): number {
  return Math.round(cents) / 100;
}

/** pt-BR: 341 → "5 h 41 min"; 480 → "8 h"; 0 → "0 min". en: "5h 41m", "8h", "0m". */
export function formatDuration(minutes: number): string {
  const total = Math.floor(minutes + 1e-9);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const [hu, mu] = getLanguage() === "en" ? ["h", "m"] : [" h", " min"];
  if (h === 0) return `${m}${mu}`;
  if (m === 0) return `${h}${hu}`;
  return `${h}${hu} ${m}${mu}`;
}

/** pt-BR: 540 → "9h"; 570 → "9h30". en: 540 → "9am"; 570 → "9:30am"; 1080 → "6pm". */
export function formatHourShort(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  const mm = String(m).padStart(2, "0");
  if (getLanguage() === "en") {
    const suffix = h % 24 < 12 ? "am" : "pm";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return m === 0 ? `${h12}${suffix}` : `${h12}:${mm}${suffix}`;
  }
  return m === 0 ? `${h}h` : `${h}h${mm}`;
}

/** Short weekday names, indexed like `Date.getDay()` (0 = Sunday). */
export function weekdayNames(): string[] {
  return messages().format.weekdays;
}

/** Display order: Monday to Sunday. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** [1,2,3,4,5] → "seg–sex"; [1,3] → "seg, qua"; [1,2,3,5] → "seg–qua, sex". */
export function formatWeekdays(weekdays: number[]): string {
  const names = weekdayNames();
  const pos = [...new Set(weekdays)].map((wd) => WEEK_ORDER.indexOf(wd)).sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < pos.length) {
    let j = i;
    while (j + 1 < pos.length && pos[j + 1] === pos[j] + 1) j++;
    const a = names[WEEK_ORDER[pos[i]]];
    const b = names[WEEK_ORDER[pos[j]]];
    if (j === i) parts.push(a);
    else if (j === i + 1) parts.push(a, b);
    else parts.push(`${a}–${b}`);
    i = j + 1;
  }
  return parts.join(", ");
}

export function formatRanges(ranges: Range[]): string {
  return joinList(ranges.map((r) => `${formatHourShort(r.start)}–${formatHourShort(r.end)}`));
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${messages().format.and} ${items[items.length - 1]}`;
}

/** Text of the overlap warning shown when saving a source. */
export function overlapMessage(overlaps: Overlap[]): string {
  const t = messages();
  return overlaps
    .map((o) => {
      const where = joinList(
        o.groups.map((g) => `${formatWeekdays(g.weekdays)}, ${formatRanges(g.ranges)}`),
      );
      return t.jobForm.overlap(o.jobName, where);
    })
    .join(" ");
}

export type DateStyle = "date" | "dayMonth" | "weekdayDayMonth";

/** "2026-12-09" → "09/12/2026" (pt-BR) or "12/09/2026" (en); other styles: "09/12", "qua, 09/12". */
export function formatDate(key: DateKey, style: DateStyle = "date"): string {
  return format(parseDateKey(key), messages().format[style], { locale: dateLocale() });
}

export function formatDateTime(iso: string): string {
  return format(new Date(iso), messages().format.dateTime, { locale: dateLocale() });
}

/** Month title for the month navigator: "Dezembro de 2026" / "December 2026". */
export function formatMonthTitle(date: Date): string {
  const raw = format(date, messages().format.monthTitle, { locale: dateLocale() });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/**
 * "25,50", "25.50", "1.234,56" or "1,234.56" → cents. A separator followed by 1–2 digits at the end
 * is the decimal one; otherwise the language's thousands separator is ignored. Returns null if invalid.
 */
export function parseMoneyInput(text: string): number | null {
  const clean = text.trim().replace(/\s/g, "").replace(/^(R\$|US\$|\$)/, "");
  if (!clean) return null;
  let integer: string;
  let fraction = "";
  const m = /^(.*?)([.,])(\d{0,2})$/.exec(clean);
  if (m) {
    integer = m[1].replace(/[.,]/g, "");
    fraction = m[3];
  } else {
    integer = clean.replace(getLanguage() === "en" ? /,/g : /\./g, "");
  }
  if (!/^\d+$/.test(integer)) return null;
  return Math.round(Number(`${integer}.${fraction || "0"}`) * 100);
}

/** Decimal separator of the current language. */
export function decimalSeparator(): string {
  return getLanguage() === "en" ? "." : ",";
}

/** 2550 → "25,50" (pt-BR) or "25.50" (en), to fill inputs. */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", decimalSeparator());
}
