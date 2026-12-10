import { addDays, format, getDaysInMonth, isValid, parse } from "date-fns";
import type { DateKey, MonthKey } from "./types";

/** Local date → `yyyy-MM-dd`. */
export function toDateKey(date: Date): DateKey {
  return format(date, "yyyy-MM-dd");
}

/** Local date → `yyyy-MM`. */
export function toMonthKey(date: Date): MonthKey {
  return format(date, "yyyy-MM");
}

/** `yyyy-MM-dd` → local midnight of that day. */
export function parseDateKey(key: DateKey): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isValidDateKey(key: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && isValid(parse(key, "yyyy-MM-dd", new Date(2000, 0, 1)));
}

/** `yyyy-MM` → first day of the month, local midnight. */
export function parseMonthKey(key: MonthKey): Date {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1);
}

export function addDaysKey(key: DateKey, days: number): DateKey {
  return toDateKey(addDays(parseDateKey(key), days));
}

export function weekdayOf(key: DateKey): number {
  return parseDateKey(key).getDay();
}

export function monthOf(key: DateKey): MonthKey {
  return key.slice(0, 7);
}

export function dayOfMonth(key: DateKey): number {
  return Number(key.slice(8, 10));
}

export function daysInMonthKey(month: MonthKey): number {
  return getDaysInMonth(parseMonthKey(month));
}

/** All dates of the month. */
export function monthDays(month: MonthKey): DateKey[] {
  const n = daysInMonthKey(month);
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

/** Local clock minutes since midnight, with fraction. */
export function clockMinutes(date: Date): number {
  return (
    date.getHours() * 60 +
    date.getMinutes() +
    date.getSeconds() / 60 +
    date.getMilliseconds() / 60000
  );
}

/** "09:30" → 570. Accepts "24:00" → 1440. Returns null if invalid. */
export function parseClock(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59 || h > 24 || (h === 24 && min !== 0)) return null;
  return h * 60 + min;
}

/** 570 → "09:30". */
export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Iterates the dates from `from` to `to` (inclusive). `yyyy-MM-dd` keys compare correctly as strings. */
export function* eachDay(from: DateKey, to: DateKey): Generator<DateKey> {
  let cur = from;
  while (cur <= to) {
    yield cur;
    cur = addDaysKey(cur, 1);
  }
}

export function maxKey(a: DateKey, b: DateKey): DateKey {
  return a > b ? a : b;
}

export function minKey(a: DateKey, b: DateKey): DateKey {
  return a < b ? a : b;
}
