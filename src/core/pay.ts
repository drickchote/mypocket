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

/** Datas de pagamento da fonte dentro de um mês. */
export function payDatesInMonth(job: Job, month: MonthKey): DateKey[] {
  const dim = daysInMonthKey(month);
  const day = Math.min(Math.max(1, Math.round(job.payDay)), 31);
  const dates = new Set<number>();
  if (job.payCycle === "mensal") {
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

/** Último pagamento estritamente antes de `today`. */
export function lastPayDateBefore(job: Job, today: DateKey): DateKey {
  const month = today.slice(0, 7);
  for (let i = 0; i <= 2; i++) {
    const dates = payDatesInMonth(job, monthShift(month, -i)).filter((d) => d < today);
    if (dates.length) return dates[dates.length - 1];
  }
  return addDaysKey(today, -31);
}

/** Próximo pagamento em `today` ou depois. */
export function nextPayDate(job: Job, today: DateKey): DateKey {
  const month = today.slice(0, 7);
  for (let i = 0; i <= 2; i++) {
    const dates = payDatesInMonth(job, monthShift(month, i)).filter((d) => d >= today);
    if (dates.length) return dates[0];
  }
  return addDaysKey(today, 31);
}

export interface Accumulated extends RangeTotal {
  /** Primeiro dia somado (dia seguinte ao último pagamento, ou o início da fonte). */
  from: DateKey;
  nextPayDate: DateKey;
}

/** Acumulado desde o último pagamento até agora. */
export function accumulatedUntilPay(job: Job, now: Date, index: CoreIndex): Accumulated {
  const today = toDateKey(now);
  const from = maxKey(addDaysKey(lastPayDateBefore(job, today), 1), job.startDate);
  const total = sumJobRange(job, { from, to: today }, now, index);
  return { ...total, from, nextPayDate: nextPayDate(job, today) };
}

/** Projeção do mês de `now`: soma do valor do dia completo de cada dia do mês. */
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
