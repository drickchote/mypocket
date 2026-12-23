import {
  endOfMonth,
  endOfWeek,
  endOfYear,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";
import { computeJobDay, computeJobFullDay, type CoreIndex } from "./day";
import { eachDay, maxKey, minKey, toDateKey } from "./time";
import type { DateKey, Job, Period } from "./types";

export interface DateRange {
  from: DateKey;
  to: DateKey;
}

/**
 * Date range of the calendar period containing `now`. Week = Monday to Sunday.
 * "total" goes from `firstDay` (the earliest start among the sources) to today.
 */
export function periodRange(period: Period, now: Date, firstDay?: DateKey): DateRange {
  switch (period) {
    case "day":
      return { from: toDateKey(now), to: toDateKey(now) };
    case "week":
      return {
        from: toDateKey(startOfWeek(now, { weekStartsOn: 1 })),
        to: toDateKey(endOfWeek(now, { weekStartsOn: 1 })),
      };
    case "month":
      return { from: toDateKey(startOfMonth(now)), to: toDateKey(endOfMonth(now)) };
    case "year":
      return { from: toDateKey(startOfYear(now)), to: toDateKey(endOfYear(now)) };
    case "total": {
      const today = toDateKey(now);
      return { from: firstDay && firstDay < today ? firstDay : today, to: today };
    }
  }
}

export interface RangeTotal {
  minutes: number;
  /** Cents (with fraction) in the source's currency. */
  cents: number;
}

/**
 * Sums a source from `from` to `to`, reading the clock at `now`.
 * Only walks the days between the source's start and today (future days are worth zero).
 */
export function sumJobRange(
  job: Job,
  range: DateRange,
  now: Date,
  index: CoreIndex,
): RangeTotal {
  const from = maxKey(range.from, job.startDate);
  let to = minKey(range.to, toDateKey(now));
  if (job.endDate) to = minKey(to, job.endDate);
  let minutes = 0;
  let cents = 0;
  if (job.archivedAt || from > to) return { minutes, cents };
  const today = toDateKey(now);
  for (const day of eachDay(from, to)) {
    const r = day < today ? computeJobFullDay(job, day, index) : computeJobDay(job, day, now, index);
    minutes += r.minutes;
    cents += r.cents;
  }
  return { minutes, cents };
}
