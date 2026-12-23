import { containsPoint, measure, measureUpTo, subtractRanges, unionRanges } from "./intervals";
import {
  addDaysKey,
  clockMinutes,
  dayOfMonth,
  monthDays,
  monthOf,
  parseDateKey,
  toDateKey,
  weekdayOf,
} from "./time";
import type { Adjustment, CoreData, DateKey, Job, MonthCalendar, MonthKey, Range, RateEntry } from "./types";

/** Data index for fast lookup by (source, day) and (source, month). */
export interface CoreIndex {
  data: CoreData;
  adjustments: Map<string, Adjustment[]>;
  calendars: Map<string, MonthCalendar>;
  /** Memo of `monthPlannedMinutes` (read once per day of the period, every second). */
  plannedMinutes: WeakMap<Job, Map<MonthKey, number>>;
  /** Memo of `computeJobFullDay`: a finished day no longer depends on the clock. */
  fullDays: WeakMap<Job, Map<DateKey, DayResult>>;
}

const indexCache = new WeakMap<CoreData, CoreIndex>();

/** Builds (and memoizes by reference) the data index. Pure: the same object yields the same index. */
export function indexData(data: CoreData): CoreIndex {
  const cached = indexCache.get(data);
  if (cached) return cached;
  const adjustments = new Map<string, Adjustment[]>();
  for (const a of data.adjustments) {
    const key = `${a.jobId}:${a.date}`;
    const list = adjustments.get(key);
    if (list) list.push(a);
    else adjustments.set(key, [a]);
  }
  const calendars = new Map<string, MonthCalendar>();
  for (const c of data.calendars) calendars.set(`${c.jobId}:${c.month}`, c);
  const index: CoreIndex = { data, adjustments, calendars, plannedMinutes: new WeakMap(), fullDays: new WeakMap() };
  indexCache.set(data, index);
  return index;
}

/** The source's schedule intervals on a weekday. */
export function scheduleRangesFor(job: Job, weekday: number): Range[] {
  return unionRanges(
    job.schedule.filter((s) => s.weekday === weekday).map((s) => ({ start: s.start, end: s.end })),
  );
}

/** Weekdays (0–6) that have some interval in the schedule. */
export function scheduleWeekdays(job: Job): number[] {
  return [...new Set(job.schedule.filter((s) => s.end > s.start).map((s) => s.weekday))].sort();
}

/** Default workdays of a month: the days whose weekday has a schedule. */
export function defaultWorkdays(job: Job, month: string, days: DateKey[]): number[] {
  const weekdays = new Set(scheduleWeekdays(job));
  return days.filter((d) => monthOf(d) === month && weekdays.has(weekdayOf(d))).map(dayOfMonth);
}

/** Does the day count per the calendar? A confirmed month uses the marked days; otherwise, the schedule's weekdays. */
export function isWorkday(job: Job, day: DateKey, index: CoreIndex): boolean {
  const cal = index.calendars.get(`${job.id}:${monthOf(day)}`);
  if (cal && cal.confirmedAt) return cal.workdays.includes(dayOfMonth(day));
  return scheduleWeekdays(job).includes(weekdayOf(day));
}

/** Is the source in effect on the day (between start and end, not archived)? */
export function isJobActiveOn(job: Job, day: DateKey): boolean {
  if (job.archivedAt) return false;
  if (day < job.startDate) return false;
  if (job.endDate && day > job.endDate) return false;
  return true;
}

/** Rate in effect on the day, as registered (per hour or per month). Null if the source has none. */
export function rateEntryFor(job: Job, day: DateKey): RateEntry | null {
  if (job.rates.length === 0) return null;
  const sorted = [...job.rates].sort((a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : 0));
  let rate = sorted[0];
  for (const r of sorted) {
    if (r.since <= day) rate = r;
  }
  return rate;
}

/**
 * Minutes a monthly salary pays for: the month's workdays × their shift (capped at the daily max).
 * Covers the whole month even if the source starts or ends in the middle of it (the salary is then
 * prorated) and ignores adjustments, so overtime adds to the salary and removed hours reduce it.
 * A month confirmed without any workday falls back to the schedule's weekdays.
 */
export function monthPlannedMinutes(job: Job, month: MonthKey, index: CoreIndex): number {
  let months = index.plannedMinutes.get(job);
  if (!months) index.plannedMinutes.set(job, (months = new Map()));
  const cached = months.get(month);
  if (cached !== undefined) return cached;

  const days = monthDays(month);
  const byWeekday = Array.from({ length: 7 }, (_, wd) =>
    Math.min(job.maxMinutesPerDay, measure(scheduleRangesFor(job, wd))),
  );
  const sum = (list: DateKey[]) => list.reduce((total, d) => total + byWeekday[weekdayOf(d)], 0);
  const minutes = sum(days.filter((d) => isWorkday(job, d, index))) || sum(days);
  months.set(month, minutes);
  return minutes;
}

/** Value of the hour (cents, with fraction) on the day. A monthly salary is spread over the month's planned hours. */
export function rateFor(job: Job, day: DateKey, index: CoreIndex): number {
  const rate = rateEntryFor(job, day);
  if (!rate) return 0;
  if (rate.unit === "hour") return rate.cents;
  const minutes = monthPlannedMinutes(job, monthOf(day), index);
  return minutes > 0 ? (rate.cents * 60) / minutes : 0;
}

/** Length of a "full day": min(cap, longest daily shift in the schedule). */
export function fullDayMinutes(job: Job): number {
  let longest = 0;
  for (let wd = 0; wd < 7; wd++) longest = Math.max(longest, measure(scheduleRangesFor(job, wd)));
  if (longest === 0) return job.maxMinutesPerDay;
  return Math.min(job.maxMinutesPerDay, longest);
}

export interface DayResult {
  day: DateKey;
  /** Minutes counted up to `now` (cap and adjustments applied). */
  minutes: number;
  /** Minutes the day is worth once it ends. */
  targetMinutes: number;
  /** Earnings in cents (with fraction) in the source's currency. */
  cents: number;
  centsPerHour: number;
  /** Counting now: inside the window and below the target. */
  active: boolean;
  /** Reached the day's target (target > 0). */
  reachedTarget: boolean;
}

const EMPTY = (day: DateKey, centsPerHour: number): DayResult => ({
  day,
  minutes: 0,
  targetMinutes: 0,
  cents: 0,
  centsPerHour,
  active: false,
  reachedTarget: false,
});

/**
 * A source's earnings on a day, reading the clock at `now`.
 * Past days count in full; future days are worth zero; today counts up to `now`.
 */
export function computeJobDay(job: Job, day: DateKey, now: Date, index: CoreIndex): DayResult {
  const centsPerHour = rateFor(job, day, index);
  if (!isJobActiveOn(job, day)) return EMPTY(day, centsPerHour);

  const today = toDateKey(now);
  if (day > today) return EMPTY(day, centsPerHour);

  const adjustments = index.adjustments.get(`${job.id}:${day}`) ?? [];
  let ranges: Range[] = isWorkday(job, day, index) ? scheduleRangesFor(job, weekdayOf(day)) : [];
  let extraMinutes = 0;
  let removeMinutes = 0;
  let fill = false;
  const extraRanges: Range[] = [];
  const removeRanges: Range[] = [];

  for (const a of adjustments) {
    const hasRange = a.start !== null && a.end !== null && a.end > a.start;
    if (a.kind === "extra") {
      if (hasRange) extraRanges.push({ start: a.start!, end: a.end! });
      else extraMinutes += Math.max(0, a.minutes ?? 0);
    } else if (a.kind === "remove") {
      if (hasRange) removeRanges.push({ start: a.start!, end: a.end! });
      else removeMinutes += Math.max(0, a.minutes ?? 0);
    } else if (a.kind === "fill_day") {
      fill = true;
    }
  }

  ranges = subtractRanges(unionRanges([...ranges, ...extraRanges]), removeRanges);
  const fillMinutes = fill ? fullDayMinutes(job) : 0;
  const fullMinutes = Math.max(measure(ranges) + extraMinutes, fillMinutes);
  const targetMinutes = Math.max(0, Math.min(job.maxMinutesPerDay, fullMinutes) - removeMinutes);

  let elapsed: number;
  let insideWindow = false;
  if (day < today) {
    elapsed = fullMinutes;
  } else {
    const nowMin = clockMinutes(now);
    elapsed = Math.max(measureUpTo(ranges, nowMin) + extraMinutes, fillMinutes);
    insideWindow = containsPoint(ranges, nowMin);
  }

  const minutes = Math.min(elapsed, targetMinutes);
  const reachedTarget = targetMinutes > 0 && minutes >= targetMinutes;
  return {
    day,
    minutes,
    targetMinutes,
    cents: (centsPerHour * minutes) / 60,
    centsPerHour,
    active: insideWindow && !reachedTarget,
    reachedTarget,
  };
}

/** Value of the full day (as if the day had already ended). */
export function computeJobFullDay(job: Job, day: DateKey, index: CoreIndex): DayResult {
  let days = index.fullDays.get(job);
  if (!days) index.fullDays.set(job, (days = new Map()));
  let result = days.get(day);
  if (!result) {
    // "end of day" instead of "now": look from the following midnight.
    result = computeJobDay(job, day, parseDateKey(addDaysKey(day, 1)), index);
    days.set(day, result);
  }
  return result;
}
