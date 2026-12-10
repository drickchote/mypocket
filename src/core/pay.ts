import { addMonths } from "date-fns";
import { computeJobFullDay, type CoreIndex } from "./day";
import { sumJobRange, type RangeTotal } from "./periods";
import {
  addDaysKey,
  daysInMonthKey,
  eachDay,
  maxKey,
  minKey,
  monthDays,
  parseMonthKey,
  toDateKey,
  toMonthKey,
} from "./time";
import type { DateKey, Job, MonthKey } from "./types";

/** The source's pay dates within a month. */
export function payDatesInMonth(job: Job, month: MonthKey): DateKey[] {
  const dim = daysInMonthKey(month);
  const day = Math.min(Math.max(1, Math.round(job.payDay)), 31);
  const dates = new Set<number>();
  if (job.payCycle === "monthly") {
    dates.add(Math.min(day, dim));
  } else {
    const first = Math.min(day, 15);
    dates.add(first);
    dates.add(first === 15 ? dim : Math.min(first + 15, dim));
  }
  return [...dates].sort((a, b) => a - b).map((d) => `${month}-${String(d).padStart(2, "0")}`);
}

function monthShift(month: MonthKey, delta: number): MonthKey {
  return toMonthKey(addMonths(parseMonthKey(month), delta));
}

/** Last payment strictly before `today`. */
export function lastPayDateBefore(job: Job, today: DateKey): DateKey {
  const month = today.slice(0, 7);
  for (let i = 0; i <= 2; i++) {
    const dates = payDatesInMonth(job, monthShift(month, -i)).filter((d) => d < today);
    if (dates.length) return dates[dates.length - 1];
  }
  return addDaysKey(today, -31);
}

/** Next payment on or after `today`. */
export function nextPayDate(job: Job, today: DateKey): DateKey {
  const month = today.slice(0, 7);
  for (let i = 0; i <= 2; i++) {
    const dates = payDatesInMonth(job, monthShift(month, i)).filter((d) => d >= today);
    if (dates.length) return dates[0];
  }
  return addDaysKey(today, 31);
}

export interface Accumulated extends RangeTotal {
  /** First day summed (the day after the last payment, or the source's start). */
  from: DateKey;
  nextPayDate: DateKey;
}

/** Accumulated from the last payment until now. */
export function accumulatedUntilPay(job: Job, now: Date, index: CoreIndex): Accumulated {
  const today = toDateKey(now);
  const from = maxKey(addDaysKey(lastPayDateBefore(job, today), 1), job.startDate);
  const total = sumJobRange(job, { from, to: today }, now, index);
  return { ...total, from, nextPayDate: nextPayDate(job, today) };
}

/** Projection for the month of `now`: sum of the full-day value of each day of the month. */
export function monthProjection(job: Job, now: Date, index: CoreIndex): RangeTotal {
  const days = monthDays(toMonthKey(now));
  const from = maxKey(days[0], job.startDate);
  let to = days[days.length - 1];
  if (job.endDate) to = minKey(to, job.endDate);
  let minutes = 0;
  let cents = 0;
  if (job.archivedAt || from > to) return { minutes, cents };
  for (const day of eachDay(from, to)) {
    const r = computeJobFullDay(job, day, index);
    minutes += r.minutes;
    cents += r.cents;
  }
  return { minutes, cents };
}
