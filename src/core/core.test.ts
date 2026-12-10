import { describe, expect, it } from "vitest";
import {
  accumulatedUntilPay,
  computeInsights,
  computeJobDay,
  computeSnapshot,
  convertCents,
  findOverlaps,
  indexData,
  isWorkday,
  lastPayDateBefore,
  monthProjection,
  nextPayDate,
  payDatesInMonth,
  periodRange,
  rateFor,
  sumInsights,
  sumJobRange,
  unconfirmedCurrentMonth,
  type Adjustment,
  type CoreData,
  type Job,
  type MonthCalendar,
  type ScheduleInterval,
} from "./index";

// Referência: dezembro de 2026. 1/12 é terça; 7/12 é segunda; 9/12 é quarta.
const at = (day: number, h: number, m = 0, month = 12, year = 2026) =>
  new Date(year, month - 1, day, h, m);

const weekdays = (days: number[], ...ranges: [number, number][]): ScheduleInterval[] =>
  days.flatMap((weekday) => ranges.map(([start, end]) => ({ weekday, start: start * 60, end: end * 60 })));

const MON_FRI = [1, 2, 3, 4, 5];

let nextId = 1;
function job(over: Partial<Job> = {}): Job {
  return {
    id: nextId++,
    name: "Trabalho 1",
    color: "#22c55e",
    currency: "USD",
    startDate: "2026-12-01",
    endDate: null,
    payCycle: "mensal",
    payDay: 31,
    maxMinutesPerDay: 8 * 60,
    archivedAt: null,
    active: true,
    rates: [{ centsPerHour: 2500, since: "2026-12-01" }],
    schedule: weekdays(MON_FRI, [9, 18]),
    ...over,
  };
}

function data(jobs: Job[], adjustments: Adjustment[] = [], calendars: MonthCalendar[] = []): CoreData {
  return { jobs, adjustments, calendars };
}

function day(j: Job, key: string, now: Date, d: CoreData = data([j])) {
  return computeJobDay(j, key, now, indexData(d));
}

describe("janela de trabalho (Trabalho 1, 9h–18h, máx. 8 h, US$ 25/h)", () => {
  const j = job();

  it("antes do início da janela não conta nada", () => {
    const r = day(j, "2026-12-09", at(9, 8));
    expect(r.minutes).toBe(0);
    expect(r.cents).toBe(0);
    expect(r.active).toBe(false);
    expect(computeSnapshot(data([j]), at(9, 8), "dia", "USD", null).status).toBe("fora_do_horario");
  });

  it("no meio da janela conta o tempo decorrido (12:30 → 3 h 30 min, US$ 87,50)", () => {
    const r = day(j, "2026-12-09", at(9, 12, 30));
    expect(r.minutes).toBe(210);
    expect(r.cents).toBe(8750);
    expect(r.active).toBe(true);
    expect(computeSnapshot(data([j]), at(9, 12, 30), "dia", "USD", null).status).toBe("no_horario");
  });

  it("conta segundo a segundo", () => {
    const r = day(j, "2026-12-09", new Date(2026, 11, 9, 9, 0, 30));
    expect(r.minutes).toBeCloseTo(0.5, 6);
    expect(r.cents).toBeCloseTo(2500 / 120, 6);
  });

  it("para de contar ao bater o máximo de horas, mesmo com a janela aberta", () => {
    const at17 = day(j, "2026-12-09", at(9, 17));
    expect(at17.minutes).toBe(480);
    expect(at17.cents).toBe(20000);
    const at1745 = day(j, "2026-12-09", at(9, 17, 45));
    expect(at1745.minutes).toBe(480);
    expect(at1745.cents).toBe(20000);
    expect(at1745.active).toBe(false);
    expect(at1745.reachedTarget).toBe(true);
    expect(computeSnapshot(data([j]), at(9, 17, 45), "dia", "USD", null).status).toBe("meta_batida");
  });

  it('"liguei o PC às 21h": o dia aparece completo sem nada ter rodado', () => {
    const snap = computeSnapshot(data([j]), at(9, 21), "dia", "USD", null);
    expect(snap.totalCents).toBe(20000);
    expect(snap.minutes).toBe(480);
    expect(snap.activeJobs).toHaveLength(0);
  });

  it("fim de semana não conta", () => {
    expect(day(j, "2026-12-12", at(12, 12)).minutes).toBe(0);
  });

  it("dias futuros valem zero", () => {
    expect(day(j, "2026-12-10", at(9, 12)).minutes).toBe(0);
  });
});

describe("duas fontes com horários sobrepostos", () => {
  it("contam juntas e o widget mostra a soma", () => {
    const t1 = job({ name: "Trabalho 1" });
    const t2 = job({ name: "Trabalho 2", rates: [{ centsPerHour: 1750, since: "2026-12-01" }], payCycle: "quinzenal", payDay: 15 });
    const snap = computeSnapshot(data([t1, t2]), at(9, 12, 30), "dia", "USD", null);
    expect(snap.totalCents).toBe(8750 + 6125);
    expect(snap.minutes).toBe(420);
    expect(snap.activeJobs.map((x) => x.name)).toEqual(["Trabalho 1", "Trabalho 2"]);
    expect(snap.activeCentsPerMinute).toBeCloseTo((2500 + 1750) / 60, 9);
  });

  it("o cadastro detecta a sobreposição para o aviso", () => {
    const t1 = job({ name: "Trabalho 1" });
    const overlaps = findOverlaps(
      { id: null, schedule: weekdays(MON_FRI, [8, 12]), startDate: "2026-12-01", endDate: null },
      [t1],
    );
    expect(overlaps).toEqual([
      { jobId: t1.id, jobName: "Trabalho 1", groups: [{ weekdays: [1, 2, 3, 4, 5], ranges: [{ start: 540, end: 720 }] }] },
    ]);
  });

  it("sem sobreposição quando as datas não se cruzam ou a outra fonte está arquivada", () => {
    const ended = job({ endDate: "2026-11-30", startDate: "2026-01-01" });
    const archived = job({ archivedAt: "2026-12-01T00:00:00Z" });
    const candidate = { id: null, schedule: weekdays(MON_FRI, [9, 18]), startDate: "2026-12-01", endDate: null };
    expect(findOverlaps(candidate, [ended, archived])).toEqual([]);
  });
});

describe("data de início meses no passado", () => {
  const j = job({ startDate: "2026-06-01", rates: [{ centsPerHour: 2500, since: "2026-06-01" }] });
  const d = data([j]);
  const now = at(9, 12, 30);

  it("semana (segunda a domingo): seg e ter completos + quarta até agora", () => {
    expect(periodRange("semana", now)).toEqual({ from: "2026-12-07", to: "2026-12-13" });
    const snap = computeSnapshot(d, now, "semana", "USD", null);
    expect(snap.minutes).toBe(2 * 480 + 210);
    expect(snap.totalCents).toBe(2 * 20000 + 8750);
  });

  it("mês: 1–4 e 7–8 de dezembro completos + hoje", () => {
    const snap = computeSnapshot(d, now, "mes", "USD", null);
    expect(snap.minutes).toBe(6 * 480 + 210);
    expect(snap.totalCents).toBe(6 * 20000 + 8750);
  });

  it("ano: só a partir da data de início (137 dias úteis de 1/6 a 8/12) + hoje", () => {
    const snap = computeSnapshot(d, now, "ano", "USD", null);
    expect(snap.minutes).toBe(137 * 480 + 210);
    expect(snap.totalCents).toBe(137 * 20000 + 8750);
  });

  it("a semana que cruza a data de início só conta a partir dela", () => {
    const late = job({ startDate: "2026-12-09" });
    const snap = computeSnapshot(data([late]), at(10, 21), "semana", "USD", null);
    expect(snap.minutes).toBe(2 * 480);
  });
});

describe("data de fim", () => {
  const j = job({ endDate: "2026-12-04" });

  it("depois da data de fim nada conta, mas o histórico fica", () => {
    const d = data([j]);
    const now = at(9, 12, 30);
    expect(day(j, "2026-12-09", now).minutes).toBe(0);
    expect(computeSnapshot(d, now, "semana", "USD", null).minutes).toBe(0);
    expect(computeSnapshot(d, now, "mes", "USD", null).minutes).toBe(4 * 480);
    expect(computeSnapshot(d, now, "dia", "USD", null).status).toBe("fora_do_horario");
  });

  it("o próprio dia de fim conta (inclusivo)", () => {
    expect(day(j, "2026-12-04", at(4, 21)).minutes).toBe(480);
  });

  it("fonte arquivada sai dos cálculos", () => {
    const archived = job({ archivedAt: "2026-12-05T10:00:00Z" });
    expect(computeSnapshot(data([archived]), at(9, 21), "mes", "USD", null).totalCents).toBe(0);
  });
});

describe("fonte fora do total (planejada)", () => {
  const t1 = job({ name: "Trabalho 1" });
  const planned = job({ name: "Freela planejado", active: false, rates: [{ centsPerHour: 4000, since: "2026-12-01" }] });
  const d = data([t1, planned]);
  const now = at(9, 12, 30);

  it("não entra na soma, no tempo contado nem nas fontes ativas do widget", () => {
    const snap = computeSnapshot(d, now, "dia", "USD", null);
    expect(snap.totalCents).toBe(8750);
    expect(snap.minutes).toBe(210);
    expect(snap.activeJobs.map((x) => x.name)).toEqual(["Trabalho 1"]);
    expect(computeInsights(d, now).map((i) => i.job.name)).toEqual(["Trabalho 1"]);
    expect(unconfirmedCurrentMonth(d, now).map((x) => x.name)).toEqual(["Trabalho 1"]);
  });

  it("ao ligar, passa a somar como qualquer outra fonte", () => {
    const on = data([t1, { ...planned, active: true }]);
    expect(computeSnapshot(on, now, "dia", "USD", null).totalCents).toBe(8750 + 3.5 * 4000);
  });

  it("o cálculo do dia continua disponível para planejar (projeção)", () => {
    expect(monthProjection(planned, now, indexData(d)).cents).toBe(23 * 8 * 4000);
  });

  it("não gera aviso de sobreposição", () => {
    const candidate = { id: null, schedule: weekdays(MON_FRI, [9, 18]), startDate: "2026-12-01", endDate: null };
    expect(findOverlaps(candidate, [planned]).map((o) => o.jobName)).toEqual([]);
    expect(findOverlaps(candidate, [t1]).map((o) => o.jobName)).toEqual(["Trabalho 1"]);
  });
});

describe("calendário de dias úteis", () => {
  it("mês não confirmado usa os dias da semana do horário", () => {
    const j = job({ schedule: weekdays([1, 3, 5], [9, 18]) }); // seg, qua, sex
    const draft: MonthCalendar = { jobId: j.id, month: "2026-12", workdays: [1, 2, 3], confirmedAt: null };
    const d = data([j], [], [draft]);
    const idx = indexData(d);
    expect(isWorkday(j, "2026-12-02", idx)).toBe(true); // quarta
    expect(isWorkday(j, "2026-12-01", idx)).toBe(false); // terça, mesmo marcada no rascunho
    // 2 (qua), 4 (sex), 7 (seg) completos + 9 (qua) até 12:30
    expect(computeSnapshot(d, at(9, 12, 30), "mes", "USD", null).minutes).toBe(3 * 480 + 210);
    expect(unconfirmedCurrentMonth(d, at(9, 12)).map((x) => x.id)).toEqual([j.id]);
  });

  it("feriado desmarcado em mês confirmado não conta", () => {
    const j = job();
    const all = [1, 2, 3, 4, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 28, 29, 30, 31];
    const cal: MonthCalendar = {
      jobId: j.id,
      month: "2026-12",
      workdays: all.filter((x) => x !== 8 && x !== 25),
      confirmedAt: "2026-12-01T12:00:00Z",
    };
    const d = data([j], [], [cal]);
    expect(day(j, "2026-12-08", at(9, 12), d).minutes).toBe(0);
    expect(computeSnapshot(d, at(9, 12, 30), "mes", "USD", null).minutes).toBe(5 * 480 + 210);
    expect(monthProjection(j, at(9, 12), indexData(d)).minutes).toBe(21 * 480);
    expect(unconfirmedCurrentMonth(d, at(9, 12))).toEqual([]);
  });
});

describe("ajustes", () => {
  const adj = (jobId: number, date: string, kind: Adjustment["kind"], o: Partial<Adjustment>): Adjustment => ({
    id: nextId++,
    jobId,
    date,
    kind,
    start: null,
    end: null,
    minutes: null,
    ...o,
  });

  it("horas extras: intervalo num sábado conta em tempo real; duração conta inteira", () => {
    const j = job();
    const d = data([j], [adj(j.id, "2026-12-05", "extra", { start: 600, end: 840 })]);
    expect(day(j, "2026-12-05", at(5, 11), d).minutes).toBe(60);
    expect(day(j, "2026-12-05", at(5, 15), d).minutes).toBe(240);
    expect(day(j, "2026-12-05", at(5, 11), d).active).toBe(true);
    const d2 = data([j], [adj(j.id, "2026-12-05", "extra", { minutes: 90 })]);
    expect(day(j, "2026-12-05", at(5, 0, 1), d2).minutes).toBe(90);
  });

  it("horas extras respeitam o teto diário", () => {
    const j = job({ maxMinutesPerDay: 600 });
    const d = data([j], [adj(j.id, "2026-12-07", "extra", { start: 18 * 60, end: 20 * 60 })]);
    expect(day(j, "2026-12-07", at(7, 19), d).minutes).toBe(600); // 9h + 1h = 10 h (teto)
    expect(day(j, "2026-12-07", at(8, 9), d).minutes).toBe(600);
  });

  it('"Preencher dia" conta um dia fora do calendário como dia cheio', () => {
    const j = job();
    const d = data([j], [adj(j.id, "2026-12-05", "preencher_dia", {})]);
    expect(day(j, "2026-12-05", at(5, 8), d).minutes).toBe(480);
    expect(day(j, "2026-12-05", at(5, 8), d).cents).toBe(20000);
  });

  it("remover horas por duração reduz a meta do dia", () => {
    const j = job();
    const d = data([j], [adj(j.id, "2026-12-09", "remover", { minutes: 240 })]);
    expect(day(j, "2026-12-09", at(9, 12, 30), d).minutes).toBe(210);
    const late = day(j, "2026-12-09", at(9, 14), d);
    expect(late.minutes).toBe(240);
    expect(late.reachedTarget).toBe(true);
    expect(day(j, "2026-12-09", at(9, 21), d).cents).toBe(10000);
  });

  it("remover horas por intervalo tira o trecho da janela", () => {
    const j = job();
    const d = data([j], [adj(j.id, "2026-12-07", "remover", { start: 13 * 60, end: 18 * 60 })]);
    expect(day(j, "2026-12-07", at(9, 12), d).minutes).toBe(240);
    const r = day(j, "2026-12-07", at(7, 14), d);
    expect(r.minutes).toBe(240);
    expect(r.active).toBe(false);
  });
});

describe("mudança de taxa no meio do mês", () => {
  it("dias passados mantêm a taxa antiga", () => {
    const j = job({
      rates: [
        { centsPerHour: 3000, since: "2026-12-07" },
        { centsPerHour: 2500, since: "2026-12-01" },
      ],
    });
    expect(rateFor(j, "2026-12-04")).toBe(2500);
    expect(rateFor(j, "2026-12-07")).toBe(3000);
    expect(rateFor(j, "2026-11-01")).toBe(2500); // antes da primeira vigência: primeira taxa
    const snap = computeSnapshot(data([j]), at(9, 12, 30), "mes", "USD", null);
    expect(snap.totalCents).toBe(4 * 8 * 2500 + 2 * 8 * 3000 + 3.5 * 3000);
  });
});

describe("dois intervalos no mesmo dia (9h–12h e 13h–18h)", () => {
  const j = job({ schedule: weekdays(MON_FRI, [9, 12], [13, 18]) });

  it("o almoço não conta e o widget mostra fora do horário", () => {
    const r = day(j, "2026-12-09", at(9, 12, 30));
    expect(r.minutes).toBe(180);
    expect(r.active).toBe(false);
    expect(computeSnapshot(data([j]), at(9, 12, 30), "dia", "USD", null).status).toBe("fora_do_horario");
  });

  it("volta a contar à tarde e fecha em 8 h", () => {
    expect(day(j, "2026-12-09", at(9, 14)).minutes).toBe(240);
    expect(day(j, "2026-12-09", at(9, 14)).active).toBe(true);
    expect(day(j, "2026-12-09", at(9, 18)).minutes).toBe(480);
  });

  it("intervalos repetidos na mesma fonte não contam em dobro", () => {
    const dup = job({ schedule: [...weekdays(MON_FRI, [9, 12]), ...weekdays(MON_FRI, [10, 12])] });
    expect(day(dup, "2026-12-09", at(9, 21)).minutes).toBe(180);
  });
});

describe("conversão USD↔BRL", () => {
  it("converte nos dois sentidos", () => {
    expect(convertCents(2500, "USD", "BRL", 5.4)).toBe(13500);
    expect(convertCents(13500, "BRL", "USD", 5.4)).toBeCloseTo(2500, 9);
    expect(convertCents(100, "BRL", "BRL", null)).toBe(100);
    expect(convertCents(100, "USD", "BRL", null)).toBeNull();
  });

  it("o widget soma fontes de moedas diferentes na moeda de exibição", () => {
    const usd = job();
    const brl = job({ currency: "BRL", rates: [{ centsPerHour: 5000, since: "2026-12-01" }] });
    const snap = computeSnapshot(data([usd, brl]), at(9, 12, 30), "dia", "BRL", 5.4);
    expect(snap.totalCents).toBeCloseTo(8750 * 5.4 + 5000 * 3.5, 6);
    expect(snap.activeCentsPerMinute).toBeCloseTo((2500 * 5.4 + 5000) / 60, 6);
    expect(snap.missingRate).toBe(false);
  });

  it("sem cotação, a fonte em outra moeda fica de fora e o snapshot avisa", () => {
    const usd = job();
    const brl = job({ currency: "BRL", rates: [{ centsPerHour: 5000, since: "2026-12-01" }] });
    const snap = computeSnapshot(data([usd, brl]), at(9, 12, 30), "dia", "BRL", null);
    expect(snap.totalCents).toBe(5000 * 3.5);
    expect(snap.missingRate).toBe(true);
  });

  it("a linha de total da tabela soma as fontes na moeda de exibição", () => {
    const usd = job();
    const brl = job({ currency: "BRL", rates: [{ centsPerHour: 5000, since: "2026-12-01" }] });
    const insights = computeInsights(data([usd, brl]), at(9, 12, 30));
    const [a, b] = insights;
    const t = sumInsights(insights, "BRL", 5.4);
    expect(t.centsPerMinute).toBeCloseTo(a.centsPerMinute * 5.4 + b.centsPerMinute, 6);
    expect(t.dayCents).toBeCloseTo(a.dayCents * 5.4 + b.dayCents, 6);
    expect(t.accumulatedCents).toBeCloseTo(a.accumulated.cents * 5.4 + b.accumulated.cents, 6);
    expect(t.projectionCents).toBeCloseTo(a.projection.cents * 5.4 + b.projection.cents, 6);
    expect(t.missingRate).toBe(false);
  });

  it("sem cotação, o total deixa de fora a fonte em outra moeda", () => {
    const usd = job();
    const brl = job({ currency: "BRL", rates: [{ centsPerHour: 5000, since: "2026-12-01" }] });
    const insights = computeInsights(data([usd, brl]), at(9, 12, 30));
    const t = sumInsights(insights, "BRL", null);
    expect(t.dayCents).toBeCloseTo(insights[1].dayCents, 6);
    expect(t.missingRate).toBe(true);
  });
});

describe("pagamento, acumulado e projeção", () => {
  it("datas de pagamento mensal e quinzenal", () => {
    expect(payDatesInMonth(job({ payDay: 31 }), "2027-02")).toEqual(["2027-02-28"]);
    expect(payDatesInMonth(job({ payCycle: "quinzenal", payDay: 15 }), "2026-12")).toEqual(["2026-12-15", "2026-12-31"]);
    expect(payDatesInMonth(job({ payCycle: "quinzenal", payDay: 5 }), "2026-12")).toEqual(["2026-12-05", "2026-12-20"]);
  });

  it("último e próximo pagamento", () => {
    const j = job({ payCycle: "quinzenal", payDay: 15 });
    expect(lastPayDateBefore(j, "2026-12-09")).toBe("2026-11-30");
    expect(nextPayDate(j, "2026-12-09")).toBe("2026-12-15");
    expect(nextPayDate(j, "2026-12-15")).toBe("2026-12-15");
    expect(lastPayDateBefore(j, "2026-12-16")).toBe("2026-12-15");
  });

  it("acumulado até o pagamento soma desde o dia seguinte ao último pagamento", () => {
    const j = job({ startDate: "2026-06-01", payCycle: "quinzenal", payDay: 15 });
    const acc = accumulatedUntilPay(j, at(9, 12, 30), indexData(data([j])));
    expect(acc.from).toBe("2026-12-01");
    expect(acc.nextPayDate).toBe("2026-12-15");
    expect(acc.cents).toBe(6 * 20000 + 8750);
  });

  it("projeção do mês = dias úteis × horas por dia (limitadas ao máximo) × taxa", () => {
    const j = job();
    expect(monthProjection(j, at(9, 12), indexData(data([j]))).cents).toBe(23 * 8 * 2500);
    const [insight] = computeInsights(data([j]), at(9, 12, 30));
    expect(insight.centsPerMinute).toBeCloseTo(2500 / 60, 9);
    expect(insight.dayCents).toBe(20000);
    expect(insight.today.cents).toBe(8750);
  });

  it("sumJobRange ignora dias antes do início e depois de hoje", () => {
    const j = job({ startDate: "2026-12-08" });
    expect(sumJobRange(j, { from: "2026-12-01", to: "2026-12-31" }, at(9, 21), indexData(data([j]))).minutes).toBe(960);
  });
});
