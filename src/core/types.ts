/** Calculation core types. Nothing here depends on React or the database. */

export type Currency = "USD" | "BRL";
export type PayCycle = "monthly" | "biweekly";
/** What a rate's amount pays for: one hour or a whole month (salary). */
export type RateUnit = "hour" | "month";
/** "total" = everything since the first counted source started. */
export type Period = "day" | "week" | "month" | "year" | "total";

/** Local date in `yyyy-MM-dd` format. */
export type DateKey = string;
/** Local month in `yyyy-MM` format. */
export type MonthKey = string;

/** Work interval on a weekday, in minutes since midnight (exclusive end). */
export interface ScheduleInterval {
  /** 0 = Sunday … 6 = Saturday (like `Date.getDay()`). */
  weekday: number;
  start: number;
  end: number;
}

export interface RateEntry {
  /** Amount in whole cents per `unit`, in the source's currency. */
  cents: number;
  unit: RateUnit;
  /** First day the rate applies. */
  since: DateKey;
}

export interface Job {
  id: number;
  name: string;
  color: string;
  currency: Currency;
  startDate: DateKey;
  /** Last day that counts (inclusive), or null. */
  endDate: DateKey | null;
  payCycle: PayCycle;
  payDay: number;
  /** Daily cap in minutes. */
  maxMinutesPerDay: number;
  archivedAt: string | null;
  /** Counted in the widget and summary totals. Off = planned-only source. */
  active: boolean;
  rates: RateEntry[];
  schedule: ScheduleInterval[];
}

export type AdjustmentKind = "extra" | "fill_day" | "remove";

export interface Adjustment {
  id: number;
  jobId: number;
  date: DateKey;
  kind: AdjustmentKind;
  /** Start and end in minutes since midnight (when the adjustment is an interval). */
  start: number | null;
  end: number | null;
  /** Duration in minutes (when the adjustment is not an interval). */
  minutes: number | null;
}

export interface MonthCalendar {
  jobId: number;
  month: MonthKey;
  /** Days of the month (1–31) marked as workdays. */
  workdays: number[];
  confirmedAt: string | null;
}

export interface CoreData {
  jobs: Job[];
  adjustments: Adjustment[];
  calendars: MonthCalendar[];
}

/** A [start, end) interval in minutes of the day. */
export interface Range {
  start: number;
  end: number;
}
