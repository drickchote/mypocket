import { convertCents } from "./currency";
import { computeJobDay, fullDayMinutes, indexData, scheduleWeekdays } from "./day";
import { accumulatedUntilPay, monthProjection, type Accumulated } from "./pay";
import { periodRange, sumJobRange, type DateRange, type RangeTotal } from "./periods";
import { monthDays, toDateKey, toMonthKey } from "./time";
import type { CoreData, Currency, Job, Period } from "./types";

export type WidgetStatus = "no_horario" | "meta_batida" | "fora_do_horario";

export interface SnapshotJob {
  job: Job;
  /** Total do período, na moeda da fonte. */
  period: RangeTotal;
  /** Total do período na moeda de exibição (null se faltar cotação). */
  periodDisplayCents: number | null;
  activeNow: boolean;
  reachedTargetToday: boolean;
  centsPerHourToday: number;
}

export interface Snapshot {
  period: Period;
  range: DateRange;
  currency: Currency;
  /** Soma do período na moeda de exibição. */
  totalCents: number;
  /** Tempo contado no período, somando as fontes. */
  minutes: number;
  /** Fontes contando agora. */
  activeJobs: Job[];
  /** Valor do minuto somado das fontes contando agora, na moeda de exibição. */
  activeCentsPerMinute: number;
  status: WidgetStatus;
  /** Alguma fonte em outra moeda ficou de fora por falta de cotação. */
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

/** Valores do widget para o período escolhido. */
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
    ? "no_horario"
    : anyReached
      ? "meta_batida"
      : "fora_do_horario";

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
  /** Todos os valores em centavos na moeda da fonte. */
  centsPerHour: number;
  centsPerMinute: number;
  /** Valor de um dia cheio (min(teto, maior jornada) × taxa de hoje). */
  dayCents: number;
  today: RangeTotal;
  activeNow: boolean;
  accumulated: Accumulated;
  projection: RangeTotal;
}

/** Insights da tela: minuto, hora, dia, hoje, acumulado até o pagamento e projeção do mês. */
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
 * Fontes cujo mês atual ainda não foi confirmado (alerta âmbar).
 * Só conta fontes vigentes no mês e com horário.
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
