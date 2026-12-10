import { convertCents } from "./currency";
import { computeJobDay, fullDayMinutes, indexData, scheduleWeekdays } from "./day";
import { accumulatedUntilPay, monthProjection, type Accumulated } from "./pay";
import { periodRange, sumJobRange, type DateRange, type RangeTotal } from "./periods";
import { monthDays, toDateKey, toMonthKey } from "./time";
import type { CoreData, Currency, Job, Period } from "./types";

export type WidgetStatus = "working" | "target_reached" | "off_hours";

export interface SnapshotJob {
  job: Job;
  /** Period total, in the source's currency. */
  period: RangeTotal;
  /** Period total in the display currency (null if the exchange rate is missing). */
  periodDisplayCents: number | null;
  activeNow: boolean;
  reachedTargetToday: boolean;
  centsPerHourToday: number;
}

export interface Snapshot {
  period: Period;
  range: DateRange;
  currency: Currency;
  /** Period sum in the display currency. */
  totalCents: number;
  /** Time counted in the period, summing the sources. */
  minutes: number;
  /** Sources counting now. */
  activeJobs: Job[];
  /** Combined per-minute value of the sources counting now, in the display currency. */
  activeCentsPerMinute: number;
  status: WidgetStatus;
  /** Some source in another currency was left out for lack of an exchange rate. */
  missingRate: boolean;
  jobs: SnapshotJob[];
}

/** Is the source counted in the totals? (not archived and marked as active) */
export function countsInTotal(job: Job): boolean {
  return !job.archivedAt && job.active;
}

/** Sources summed in the widget and in the summary. */
export function countedJobs(data: CoreData): Job[] {
  return data.jobs.filter(countsInTotal);
}

/** Widget values for the chosen period. */
export function computeSnapshot(
  data: CoreData,
  now: Date,
  period: Period,
  currency: Currency,
  usdBrl: number | null,
): Snapshot {
  const index = indexData(data);
  const range = periodRange(period, now);
  const today = toDateKey(now);
  let totalCents = 0;
  let minutes = 0;
  let activeCentsPerMinute = 0;
  let missingRate = false;
  const activeJobs: Job[] = [];
  const jobs: SnapshotJob[] = [];
  let anyReached = false;

  for (const job of countedJobs(data)) {
    const day = computeJobDay(job, today, now, index);
    const total = sumJobRange(job, range, now, index);
    const display = convertCents(total.cents, job.currency, currency, usdBrl);
    if (display === null) {
      if (total.cents > 0 || day.active) missingRate = true;
    } else {
      totalCents += display;
    }
    minutes += total.minutes;
    if (day.active) {
      activeJobs.push(job);
      const perMinute = convertCents(day.centsPerHour / 60, job.currency, currency, usdBrl);
      if (perMinute !== null) activeCentsPerMinute += perMinute;
    }
    if (day.reachedTarget) anyReached = true;
    jobs.push({
      job,
      period: total,
      periodDisplayCents: display,
      activeNow: day.active,
      reachedTargetToday: day.reachedTarget,
      centsPerHourToday: day.centsPerHour,
    });
  }

  const status: WidgetStatus = activeJobs.length
    ? "working"
    : anyReached
      ? "target_reached"
      : "off_hours";

  return {
    period,
    range,
    currency,
    totalCents,
    minutes,
    activeJobs,
    activeCentsPerMinute,
    status,
    missingRate,
    jobs,
  };
}

export interface JobInsight {
  job: Job;
  /** All values in cents in the source's currency. */
  centsPerHour: number;
  centsPerMinute: number;
  /** Value of a full day (min(cap, longest shift) × today's rate). */
  dayCents: number;
  today: RangeTotal;
  activeNow: boolean;
  accumulated: Accumulated;
  projection: RangeTotal;
}

/** Main-window insights: minute, hour, day, today, accumulated until payday and month projection. */
export function computeInsights(data: CoreData, now: Date): JobInsight[] {
  const index = indexData(data);
  const today = toDateKey(now);
  return countedJobs(data).map((job) => {
    const day = computeJobDay(job, today, now, index);
    return {
      job,
      centsPerHour: day.centsPerHour,
      centsPerMinute: day.centsPerHour / 60,
      dayCents: (day.centsPerHour * fullDayMinutes(job)) / 60,
      today: { minutes: day.minutes, cents: day.cents },
      activeNow: day.active,
      accumulated: accumulatedUntilPay(job, now, index),
      projection: monthProjection(job, now, index),
    };
  });
}

export interface InsightTotals {
  /** Sums in the display currency. */
  centsPerMinute: number;
  dayCents: number;
  accumulatedCents: number;
  projectionCents: number;
  /** Some source was left out for lack of an exchange rate. */
  missingRate: boolean;
}

/** Sums the insights of all sources in the display currency (the table's total row). */
export function sumInsights(insights: JobInsight[], to: Currency, usdBrl: number | null): InsightTotals {
  const totals: InsightTotals = {
    centsPerMinute: 0,
    dayCents: 0,
    accumulatedCents: 0,
    projectionCents: 0,
    missingRate: false,
  };
  for (const i of insights) {
    const from = i.job.currency;
    const perMinute = convertCents(i.centsPerMinute, from, to, usdBrl);
    if (perMinute === null) {
      totals.missingRate = true;
      continue;
    }
    totals.centsPerMinute += perMinute;
    totals.dayCents += convertCents(i.dayCents, from, to, usdBrl) ?? 0;
    totals.accumulatedCents += convertCents(i.accumulated.cents, from, to, usdBrl) ?? 0;
    totals.projectionCents += convertCents(i.projection.cents, from, to, usdBrl) ?? 0;
  }
  return totals;
}

/**
 * Sources whose current month has not been confirmed yet (amber alert).
 * Only counts sources in effect during the month and with a schedule.
 */
export function unconfirmedCurrentMonth(data: CoreData, now: Date): Job[] {
  const month = toMonthKey(now);
  const days = monthDays(month);
  const first = days[0];
  const last = days[days.length - 1];
  return countedJobs(data).filter((job) => {
    if (job.startDate > last) return false;
    if (job.endDate && job.endDate < first) return false;
    if (scheduleWeekdays(job).length === 0) return false;
    const cal = data.calendars.find((c) => c.jobId === job.id && c.month === month);
    return !cal?.confirmedAt;
  });
}
