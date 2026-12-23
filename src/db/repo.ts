import { formatClock, parseClock, toDateKey } from "@/core/time";
import type {
  Adjustment,
  AdjustmentKind,
  CoreData,
  Currency,
  DateKey,
  Job,
  MonthCalendar,
  MonthKey,
  PayCycle,
  RateEntry,
  RateUnit,
  ScheduleInterval,
} from "@/core/types";
import { fromDb, getDb, notifyChanged, nowIso, type DbValues } from "./database";

const PAY_CYCLE_DB: DbValues<PayCycle> = { monthly: "mensal", biweekly: "quinzenal" };
const RATE_UNIT_DB: DbValues<RateUnit> = { hour: "hora", month: "mes" };
const ADJUSTMENT_KIND_DB: DbValues<AdjustmentKind> = { extra: "extra", fill_day: "preencher_dia", remove: "remover" };

// ---------- reading ----------

interface JobRow {
  id: number;
  nome: string;
  cor: string;
  moeda: string;
  data_inicio: string;
  data_fim: string | null;
  ciclo_pagamento: string;
  dia_pagamento: number;
  max_horas_dia: number;
  arquivado_em: string | null;
  ativo: number;
}
interface RateRow {
  job_id: number;
  /** Amount per `unidade` (the column name predates monthly salaries). */
  taxa_hora_centavos: number;
  unidade: string;
  vigente_desde: string;
}
interface ScheduleRow {
  job_id: number;
  dia_semana: number;
  inicio: string;
  fim: string;
}
interface AdjustmentRow {
  id: number;
  job_id: number;
  data: string;
  tipo: string;
  inicio: string | null;
  fim: string | null;
  minutos: number | null;
}
interface CalendarRow {
  job_id: number;
  ano_mes: string;
  dias_uteis: string;
  confirmado_em: string | null;
}

function parseWorkdays(json: string): number[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.map(Number).filter((n) => n >= 1 && n <= 31) : [];
  } catch {
    return [];
  }
}

/** Loads everything the core needs (including archived sources, for the Sources tab). */
export async function loadCoreData(): Promise<CoreData> {
  const db = await getDb();
  const [jobs, rates, schedules, adjustments, calendars] = await Promise.all([
    db.select<JobRow[]>("SELECT * FROM job ORDER BY id"),
    db.select<RateRow[]>("SELECT * FROM job_rate ORDER BY vigente_desde"),
    db.select<ScheduleRow[]>("SELECT * FROM job_schedule ORDER BY dia_semana, inicio"),
    db.select<AdjustmentRow[]>("SELECT * FROM adjustment ORDER BY data, inicio"),
    db.select<CalendarRow[]>("SELECT * FROM month_calendar"),
  ]);
  return {
    jobs: jobs.map(
      (r): Job => ({
        id: r.id,
        name: r.nome,
        color: r.cor,
        currency: r.moeda === "BRL" ? "BRL" : "USD",
        startDate: r.data_inicio,
        endDate: r.data_fim || null,
        payCycle: fromDb(PAY_CYCLE_DB, r.ciclo_pagamento, "monthly"),
        payDay: r.dia_pagamento,
        maxMinutesPerDay: Math.round(Number(r.max_horas_dia) * 60),
        archivedAt: r.arquivado_em,
        active: r.ativo !== 0,
        rates: rates
          .filter((x) => x.job_id === r.id)
          .map((x) => ({
            cents: x.taxa_hora_centavos,
            unit: fromDb(RATE_UNIT_DB, x.unidade, "hour"),
            since: x.vigente_desde,
          })),
        schedule: schedules
          .filter((x) => x.job_id === r.id)
          .map((x) => ({
            weekday: x.dia_semana,
            start: parseClock(x.inicio) ?? 0,
            end: parseClock(x.fim) ?? 0,
          })),
      }),
    ),
    adjustments: adjustments.map(
      (r): Adjustment => ({
        id: r.id,
        jobId: r.job_id,
        date: r.data,
        kind: fromDb(ADJUSTMENT_KIND_DB, r.tipo, "extra"),
        start: r.inicio ? parseClock(r.inicio) : null,
        end: r.fim ? parseClock(r.fim) : null,
        minutes: r.minutos,
      }),
    ),
    calendars: calendars.map(
      (r): MonthCalendar => ({
        jobId: r.job_id,
        month: r.ano_mes,
        workdays: parseWorkdays(r.dias_uteis),
        confirmedAt: r.confirmado_em,
      }),
    ),
  };
}

// ---------- income sources ----------

export interface JobInput {
  id: number | null;
  name: string;
  color: string;
  currency: Currency;
  startDate: DateKey;
  endDate: DateKey | null;
  payCycle: PayCycle;
  payDay: number;
  maxMinutesPerDay: number;
  schedule: ScheduleInterval[];
  /** Rate to store and the date from which it applies. */
  rate: RateEntry;
  /** New rate: deletes rates effective later (the new one applies from `since` onwards). */
  replaceLaterRates?: boolean;
}

async function replaceSchedule(jobId: number, schedule: ScheduleInterval[]) {
  const db = await getDb();
  await db.execute("DELETE FROM job_schedule WHERE job_id = $1", [jobId]);
  for (const s of schedule) {
    await db.execute(
      "INSERT INTO job_schedule (job_id, dia_semana, inicio, fim) VALUES ($1, $2, $3, $4)",
      [jobId, s.weekday, formatClock(s.start), formatClock(s.end)],
    );
  }
}

async function upsertRate(jobId: number, rate: RateEntry) {
  const db = await getDb();
  await db.execute(
    `INSERT INTO job_rate (job_id, taxa_hora_centavos, unidade, vigente_desde) VALUES ($1, $2, $3, $4)
     ON CONFLICT (job_id, vigente_desde) DO UPDATE SET
       taxa_hora_centavos = excluded.taxa_hora_centavos, unidade = excluded.unidade`,
    [jobId, rate.cents, RATE_UNIT_DB[rate.unit], rate.since],
  );
}

/** Creates or updates a source. Returns the id. */
export async function saveJob(input: JobInput, notify = true): Promise<number> {
  const db = await getDb();
  const values = [
    input.name.trim(),
    input.color,
    input.currency,
    input.startDate,
    input.endDate,
    PAY_CYCLE_DB[input.payCycle],
    input.payDay,
    input.maxMinutesPerDay / 60,
  ];
  let id = input.id;
  if (id === null) {
    const res = await db.execute(
      `INSERT INTO job (nome, cor, moeda, data_inicio, data_fim, ciclo_pagamento, dia_pagamento, max_horas_dia)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      values,
    );
    id = Number(res.lastInsertId);
  } else {
    await db.execute(
      `UPDATE job SET nome = $1, cor = $2, moeda = $3, data_inicio = $4, data_fim = $5,
         ciclo_pagamento = $6, dia_pagamento = $7, max_horas_dia = $8 WHERE id = $9`,
      [...values, id],
    );
  }
  await replaceSchedule(id, input.schedule);
  if (input.replaceLaterRates) {
    await db.execute("DELETE FROM job_rate WHERE job_id = $1 AND vigente_desde > $2", [id, input.rate.since]);
  }
  await upsertRate(id, input.rate);
  if (notify) await notifyChanged();
  return id;
}

export async function deleteRate(jobId: number, since: DateKey): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM job_rate WHERE job_id = $1", [jobId]);
  if ((rows[0]?.n ?? 0) <= 1) return; // a source needs at least one rate
  await db.execute("DELETE FROM job_rate WHERE job_id = $1 AND vigente_desde = $2", [jobId, since]);
  await notifyChanged();
}

export async function setJobArchived(id: number, archived: boolean): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE job SET arquivado_em = $1 WHERE id = $2", [archived ? nowIso() : null, id]);
  await notifyChanged();
}

/** Turns the source on/off in the widget and summary totals (its history and projection remain). */
export async function setJobActive(id: number, active: boolean): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE job SET ativo = $1 WHERE id = $2", [active ? 1 : 0, id]);
  await notifyChanged();
}

export async function deleteJob(id: number): Promise<void> {
  const db = await getDb();
  for (const table of ["job_rate", "job_schedule", "adjustment", "month_calendar"]) {
    await db.execute(`DELETE FROM ${table} WHERE job_id = $1`, [id]);
  }
  await db.execute("DELETE FROM job WHERE id = $1", [id]);
  await notifyChanged();
}

/** The plan's two example sources (start = today), with names in the interface language. */
export async function createExampleJobs(now: Date, names: [string, string]): Promise<void> {
  const today = toDateKey(now);
  const schedule: ScheduleInterval[] = [1, 2, 3, 4, 5].map((weekday) => ({
    weekday,
    start: 9 * 60,
    end: 18 * 60,
  }));
  const base = {
    id: null,
    currency: "USD" as const,
    startDate: today,
    endDate: null,
    maxMinutesPerDay: 8 * 60,
    schedule,
  };
  await saveJob(
    { ...base, name: names[0], color: "#22c55e", payCycle: "monthly", payDay: 31, rate: { cents: 2500, unit: "hour", since: today } },
    false,
  );
  await saveJob(
    { ...base, name: names[1], color: "#38bdf8", payCycle: "biweekly", payDay: 15, rate: { cents: 1750, unit: "hour", since: today } },
    false,
  );
  await notifyChanged();
}

// ---------- adjustments ----------

export interface AdjustmentInput {
  id: number | null;
  jobId: number;
  date: DateKey;
  kind: AdjustmentKind;
  start: number | null;
  end: number | null;
  minutes: number | null;
}

export async function saveAdjustment(a: AdjustmentInput): Promise<void> {
  const db = await getDb();
  const values = [
    a.jobId,
    a.date,
    ADJUSTMENT_KIND_DB[a.kind],
    a.start === null ? null : formatClock(a.start),
    a.end === null ? null : formatClock(a.end),
    a.minutes,
  ];
  if (a.id === null) {
    await db.execute(
      "INSERT INTO adjustment (job_id, data, tipo, inicio, fim, minutos) VALUES ($1, $2, $3, $4, $5, $6)",
      values,
    );
  } else {
    await db.execute(
      "UPDATE adjustment SET job_id = $1, data = $2, tipo = $3, inicio = $4, fim = $5, minutos = $6 WHERE id = $7",
      [...values, a.id],
    );
  }
  await notifyChanged();
}

export async function deleteAdjustment(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM adjustment WHERE id = $1", [id]);
  await notifyChanged();
}

// ---------- month calendar ----------

export async function saveCalendar(
  jobId: number,
  month: MonthKey,
  workdays: number[],
  confirmedAt: string | null,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO month_calendar (job_id, ano_mes, dias_uteis, confirmado_em) VALUES ($1, $2, $3, $4)
     ON CONFLICT (job_id, ano_mes) DO UPDATE SET dias_uteis = excluded.dias_uteis, confirmado_em = excluded.confirmado_em`,
    [jobId, month, JSON.stringify([...new Set(workdays)].sort((a, b) => a - b)), confirmedAt],
  );
  await notifyChanged();
}

// ---------- exchange rate ----------

export interface ExchangeQuote {
  value: number;
  fetchedAt: string;
  source: string;
}

export async function latestQuote(): Promise<ExchangeQuote | null> {
  const db = await getDb();
  const rows = await db.select<{ valor: number; buscado_em: string; fonte: string }[]>(
    "SELECT valor, buscado_em, fonte FROM exchange_rate WHERE par = 'USD-BRL' ORDER BY buscado_em DESC, id DESC LIMIT 1",
  );
  const r = rows[0];
  return r ? { value: Number(r.valor), fetchedAt: r.buscado_em, source: r.fonte } : null;
}

export async function insertQuote(q: ExchangeQuote): Promise<void> {
  const db = await getDb();
  await db.execute("INSERT INTO exchange_rate (par, valor, buscado_em, fonte) VALUES ('USD-BRL', $1, $2, $3)", [
    q.value,
    q.fetchedAt,
    q.source,
  ]);
  // Keeps only a short history.
  await db.execute(
    "DELETE FROM exchange_rate WHERE id NOT IN (SELECT id FROM exchange_rate ORDER BY buscado_em DESC, id DESC LIMIT 200)",
  );
  await notifyChanged();
}
