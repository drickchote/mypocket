/** Tipos do núcleo de cálculo. Nada aqui depende de React ou do banco. */

export type Currency = "USD" | "BRL";
export type PayCycle = "mensal" | "quinzenal";
export type Period = "dia" | "semana" | "mes" | "ano";

/** Data local no formato `yyyy-MM-dd`. */
export type DateKey = string;
/** Mês local no formato `yyyy-MM`. */
export type MonthKey = string;

/** Intervalo de trabalho num dia da semana, em minutos desde a meia-noite (fim exclusivo). */
export interface ScheduleInterval {
  /** 0 = domingo … 6 = sábado (como `Date.getDay()`). */
  weekday: number;
  start: number;
  end: number;
}

export interface RateEntry {
  /** Taxa por hora em centavos inteiros, na moeda da fonte. */
  centsPerHour: number;
  /** Primeiro dia em que a taxa vale. */
  since: DateKey;
}

export interface Job {
  id: number;
  name: string;
  color: string;
  currency: Currency;
  startDate: DateKey;
  /** Último dia que conta (inclusivo), ou null. */
  endDate: DateKey | null;
  payCycle: PayCycle;
  payDay: number;
  /** Teto diário em minutos. */
  maxMinutesPerDay: number;
  archivedAt: string | null;
  /** Counted in the widget and summary totals. Off = planned-only source. */
  active: boolean;
  rates: RateEntry[];
  schedule: ScheduleInterval[];
}

export type AdjustmentKind = "extra" | "preencher_dia" | "remover";

export interface Adjustment {
  id: number;
  jobId: number;
  date: DateKey;
  kind: AdjustmentKind;
  /** Início e fim em minutos desde a meia-noite (quando o ajuste é um intervalo). */
  start: number | null;
  end: number | null;
  /** Duração em minutos (quando o ajuste não é um intervalo). */
  minutes: number | null;
}

export interface MonthCalendar {
  jobId: number;
  month: MonthKey;
  /** Dias do mês (1–31) marcados como úteis. */
  workdays: number[];
  confirmedAt: string | null;
}

export interface CoreData {
  jobs: Job[];
  adjustments: Adjustment[];
  calendars: MonthCalendar[];
}

/** Um intervalo [start, end) em minutos do dia. */
export interface Range {
  start: number;
  end: number;
}
