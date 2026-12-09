import {
  endOfMonth,
  endOfWeek,
  endOfYear,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";
import { computeJobDay, type CoreIndex } from "./day";
import { eachDay, maxKey, minKey, toDateKey } from "./time";
import type { DateKey, Job, Period } from "./types";

export interface DateRange {
  from: DateKey;
  to: DateKey;
}

/** Intervalo de datas do período do calendário que contém `now`. Semana = segunda a domingo. */
export function periodRange(period: Period, now: Date): DateRange {
  switch (period) {
    case "dia":
      return { from: toDateKey(now), to: toDateKey(now) };
    case "semana":
      return {
        from: toDateKey(startOfWeek(now, { weekStartsOn: 1 })),
        to: toDateKey(endOfWeek(now, { weekStartsOn: 1 })),
      };
    case "mes":
      return { from: toDateKey(startOfMonth(now)), to: toDateKey(endOfMonth(now)) };
    case "ano":
      return { from: toDateKey(startOfYear(now)), to: toDateKey(endOfYear(now)) };
  }
}

export interface RangeTotal {
  minutes: number;
  /** Centavos (com fração) na moeda da fonte. */
  cents: number;
}

/**
 * Soma uma fonte de `from` a `to`, olhando o relógio em `now`.
 * Só percorre os dias entre o início da fonte e hoje (dias futuros valem zero).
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
  for (const day of eachDay(from, to)) {
    const r = computeJobDay(job, day, now, index);
    minutes += r.minutes;
    cents += r.cents;
  }
  return { minutes, cents };
}
