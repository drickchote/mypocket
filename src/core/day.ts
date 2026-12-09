import { containsPoint, measure, measureUpTo, subtractRanges, unionRanges } from "./intervals";
import {
  addDaysKey,
  clockMinutes,
  dayOfMonth,
  monthOf,
  parseDateKey,
  toDateKey,
  weekdayOf,
} from "./time";
import type { Adjustment, CoreData, DateKey, Job, MonthCalendar, Range } from "./types";

/** Índice dos dados para consulta rápida por (fonte, dia) e (fonte, mês). */
export interface CoreIndex {
  data: CoreData;
  adjustments: Map<string, Adjustment[]>;
  calendars: Map<string, MonthCalendar>;
}

const indexCache = new WeakMap<CoreData, CoreIndex>();

/** Cria (e memoriza por referência) o índice dos dados. Pura: o mesmo objeto gera o mesmo índice. */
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
  const index = { data, adjustments, calendars };
  indexCache.set(data, index);
  return index;
}

/** Intervalos do horário da fonte num dia da semana. */
export function scheduleRangesFor(job: Job, weekday: number): Range[] {
  return unionRanges(
    job.schedule.filter((s) => s.weekday === weekday).map((s) => ({ start: s.start, end: s.end })),
  );
}

/** Dias da semana (0–6) que têm algum intervalo no horário. */
export function scheduleWeekdays(job: Job): number[] {
  return [...new Set(job.schedule.filter((s) => s.end > s.start).map((s) => s.weekday))].sort();
}

/** Dias úteis padrão de um mês: os dias cujo dia da semana tem horário. */
export function defaultWorkdays(job: Job, month: string, days: DateKey[]): number[] {
  const weekdays = new Set(scheduleWeekdays(job));
  return days.filter((d) => monthOf(d) === month && weekdays.has(weekdayOf(d))).map(dayOfMonth);
}

/** O dia conta pelo calendário? Mês confirmado usa os dias marcados; senão, os dias da semana do horário. */
export function isWorkday(job: Job, day: DateKey, index: CoreIndex): boolean {
  const cal = index.calendars.get(`${job.id}:${monthOf(day)}`);
  if (cal && cal.confirmedAt) return cal.workdays.includes(dayOfMonth(day));
  return scheduleWeekdays(job).includes(weekdayOf(day));
}

/** A fonte está vigente no dia (entre início e fim, não arquivada)? */
export function isJobActiveOn(job: Job, day: DateKey): boolean {
  if (job.archivedAt) return false;
  if (day < job.startDate) return false;
  if (job.endDate && day > job.endDate) return false;
  return true;
}

/** Taxa (centavos/hora) vigente no dia. */
export function rateFor(job: Job, day: DateKey): number {
  if (job.rates.length === 0) return 0;
  const sorted = [...job.rates].sort((a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : 0));
  let rate = sorted[0].centsPerHour;
  for (const r of sorted) {
    if (r.since <= day) rate = r.centsPerHour;
  }
  return rate;
}

/** Duração de um "dia cheio": min(teto, maior jornada diária do horário). */
export function fullDayMinutes(job: Job): number {
  let longest = 0;
  for (let wd = 0; wd < 7; wd++) longest = Math.max(longest, measure(scheduleRangesFor(job, wd)));
  if (longest === 0) return job.maxMinutesPerDay;
  return Math.min(job.maxMinutesPerDay, longest);
}

export interface DayResult {
  day: DateKey;
  /** Minutos contados até `now` (já com teto e ajustes). */
  minutes: number;
  /** Minutos que o dia vale quando terminar. */
  targetMinutes: number;
  /** Ganho em centavos (com fração) na moeda da fonte. */
  cents: number;
  centsPerHour: number;
  /** Contando agora: dentro da janela e abaixo da meta. */
  active: boolean;
  /** Bateu a meta do dia (meta > 0). */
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
 * Ganho de uma fonte num dia, olhando o relógio em `now`.
 * Dias passados valem inteiros; dias futuros valem zero; hoje conta até `now`.
 */
export function computeJobDay(job: Job, day: DateKey, now: Date, index: CoreIndex): DayResult {
  const centsPerHour = rateFor(job, day);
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
    } else if (a.kind === "remover") {
      if (hasRange) removeRanges.push({ start: a.start!, end: a.end! });
      else removeMinutes += Math.max(0, a.minutes ?? 0);
    } else if (a.kind === "preencher_dia") {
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

/** Valor do dia completo (como se o dia já tivesse terminado). */
export function computeJobFullDay(job: Job, day: DateKey, index: CoreIndex): DayResult {
  // "fim do dia" no lugar de "agora": olhar a partir da meia-noite seguinte.
  return computeJobDay(job, day, parseDateKey(addDaysKey(day, 1)), index);
}
