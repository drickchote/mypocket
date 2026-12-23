import { describe, expect, it } from "vitest";
import {
  computeInsights,
  computeJobDay,
  computeSnapshot,
  convertCents,
  findOverlaps,
  indexData,
  isWorkday,
  lastPayDateBefore,
  monthPlannedMinutes,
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

// Reference: December 2026. Dec 1 is a Tuesday; Dec 7 is a Monday; Dec 9 is a Wednesday.
const at = (day: number, h: number, m = 0, month = 12, year = 2026) =>
  new Date(year, month - 1, day, h, m);

const weekdays = (days: number[], ...ranges: [number, number][]): ScheduleInterval[] =>
  days.flatMap((weekday) => ranges.map(([start, end]) => ({ weekday, start: start * 60, end: end * 60 })));

const MON_FRI = [1, 2, 3, 4, 5];

let nextId = 1;
function job(over: Partial<Job> = {}): Job {
  return {
    id: nextId++,
    name: "Job 1",
    color: "#22c55e",
    currency: "USD",
    startDate: "2026-12-01",
    endDate: null,
    payCycle: "monthly",
    payDay: 31,
    maxMinutesPerDay: 8 * 60,
    archivedAt: null,
    active: true,
    rates: [{ cents: 2500, unit: "hour", since: "2026-12-01" }],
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

describe("work window (Job 1, 9am–6pm, max 8 h, US$ 25/h)", () => {
  const j = job();

  it("counts nothing before the window starts", () => {
    const r = day(j, "2026-12-09", at(9, 8));
    expect(r.minutes).toBe(0);
    expect(r.cents).toBe(0);
    expect(r.active).toBe(false);
    expect(computeSnapshot(data([j]), at(9, 8), "day", "USD", null).status).toBe("off_hours");
  });

  it("counts the elapsed time in the middle of the window (12:30 → 3 h 30 min, US$ 87.50)", () => {
    const r = day(j, "2026-12-09", at(9, 12, 30));
    expect(r.minutes).toBe(210);
    expect(r.cents).toBe(8750);
    expect(r.active).toBe(true);
    expect(computeSnapshot(data([j]), at(9, 12, 30), "day", "USD", null).status).toBe("working");
  });

  it("counts second by second", () => {
    const r = day(j, "2026-12-09", new Date(2026, 11, 9, 9, 0, 30));
    expect(r.minutes).toBeCloseTo(0.5, 6);
    expect(r.cents).toBeCloseTo(2500 / 120, 6);
  });

  it("stops counting at the max hours, even with the window open", () => {
    const at17 = day(j, "2026-12-09", at(9, 17));
    expect(at17.minutes).toBe(480);
    expect(at17.cents).toBe(20000);
    const at1745 = day(j, "2026-12-09", at(9, 17, 45));
    expect(at1745.minutes).toBe(480);
    expect(at1745.cents).toBe(20000);
    expect(at1745.active).toBe(false);
    expect(at1745.reachedTarget).toBe(true);
    expect(computeSnapshot(data([j]), at(9, 17, 45), "day", "USD", null).status).toBe("target_reached");
  });

  it('"turned the PC on at 9pm": the day shows complete without anything having run', () => {
    const snap = computeSnapshot(data([j]), at(9, 21), "day", "USD", null);
    expect(snap.totalCents).toBe(20000);
    expect(snap.minutes).toBe(480);
    expect(snap.activeJobs).toHaveLength(0);
  });

  it("weekends do not count", () => {
    expect(day(j, "2026-12-12", at(12, 12)).minutes).toBe(0);
  });

  it("future days are worth zero", () => {
    expect(day(j, "2026-12-10", at(9, 12)).minutes).toBe(0);
  });
});

describe("two sources with overlapping schedules", () => {
  it("count together and the widget shows the sum", () => {
    const t1 = job({ name: "Job 1" });
    const t2 = job({ name: "Job 2", rates: [{ cents: 1750, unit: "hour", since: "2026-12-01" }], payCycle: "biweekly", payDay: 15 });
    const snap = computeSnapshot(data([t1, t2]), at(9, 12, 30), "day", "USD", null);
    expect(snap.totalCents).toBe(8750 + 6125);
    expect(snap.minutes).toBe(420);
    expect(snap.activeJobs.map((x) => x.name)).toEqual(["Job 1", "Job 2"]);
    expect(snap.activeCentsPerMinute).toBeCloseTo((2500 + 1750) / 60, 9);
  });

  it("the form detects the overlap for the warning", () => {
    const t1 = job({ name: "Job 1" });
    const overlaps = findOverlaps(
      { id: null, schedule: weekdays(MON_FRI, [8, 12]), startDate: "2026-12-01", endDate: null },
      [t1],
    );
    expect(overlaps).toEqual([
      { jobId: t1.id, jobName: "Job 1", groups: [{ weekdays: [1, 2, 3, 4, 5], ranges: [{ start: 540, end: 720 }] }] },
    ]);
  });

  it("no overlap when the dates do not intersect or the other source is archived", () => {
    const ended = job({ endDate: "2026-11-30", startDate: "2026-01-01" });
    const archived = job({ archivedAt: "2026-12-01T00:00:00Z" });
    const candidate = { id: null, schedule: weekdays(MON_FRI, [9, 18]), startDate: "2026-12-01", endDate: null };
    expect(findOverlaps(candidate, [ended, archived])).toEqual([]);
  });
});

describe("start date months in the past", () => {
  const j = job({ startDate: "2026-06-01", rates: [{ cents: 2500, unit: "hour", since: "2026-06-01" }] });
  const d = data([j]);
  const now = at(9, 12, 30);

  it("week (Monday to Sunday): Mon and Tue in full + Wednesday until now", () => {
    expect(periodRange("week", now)).toEqual({ from: "2026-12-07", to: "2026-12-13" });
    const snap = computeSnapshot(d, now, "week", "USD", null);
    expect(snap.minutes).toBe(2 * 480 + 210);
    expect(snap.totalCents).toBe(2 * 20000 + 8750);
  });

  it("month: December 1–4 and 7–8 in full + today", () => {
    const snap = computeSnapshot(d, now, "month", "USD", null);
    expect(snap.minutes).toBe(6 * 480 + 210);
    expect(snap.totalCents).toBe(6 * 20000 + 8750);
  });

  it("year: only from the start date (137 workdays from Jun 1 to Dec 8) + today", () => {
    const snap = computeSnapshot(d, now, "year", "USD", null);
    expect(snap.minutes).toBe(137 * 480 + 210);
    expect(snap.totalCents).toBe(137 * 20000 + 8750);
  });

  it("total: from the start date until now, across years", () => {
    expect(computeSnapshot(d, now, "total", "USD", null).totalCents).toBe(137 * 20000 + 8750);
    // January 5, 2027, 12:30: all of 2026 since June + Jan 1 (Fri), Jan 4 (Mon) and today until now.
    const jan = at(5, 12, 30, 1, 2027);
    const total = computeSnapshot(d, jan, "total", "USD", null);
    const year2026 = computeSnapshot(d, at(31, 23, 0), "year", "USD", null);
    expect(periodRange("total", jan, "2026-06-01")).toEqual({ from: "2026-06-01", to: "2027-01-05" });
    expect(total.minutes).toBe(year2026.minutes + 2 * 480 + 210);
    expect(total.totalCents).toBe(year2026.totalCents + 2 * 20000 + 8750);
  });

  it("total: starts at the earliest counted source and leaves out unchecked ones", () => {
    const late = job({ startDate: "2026-12-07" });
    const old = job({ startDate: "2026-01-01", active: false });
    const snap = computeSnapshot(data([j, late, old]), now, "total", "USD", null);
    expect(snap.range.from).toBe("2026-06-01");
    expect(snap.totalCents).toBe(137 * 20000 + 8750 + 2 * 20000 + 8750);
    expect(computeSnapshot(data([]), now, "total", "USD", null).range).toEqual({ from: "2026-12-09", to: "2026-12-09" });
  });

  it("total keeps counting in real time with the finished days memoized", () => {
    const first = computeSnapshot(d, at(9, 10), "total", "USD", null);
    const later = computeSnapshot(d, at(9, 11), "total", "USD", null);
    expect(later.totalCents - first.totalCents).toBe(2500);
  });

  it("a week crossing the start date only counts from it", () => {
    const late = job({ startDate: "2026-12-09" });
    const snap = computeSnapshot(data([late]), at(10, 21), "week", "USD", null);
    expect(snap.minutes).toBe(2 * 480);
  });
});

describe("end date", () => {
  const j = job({ endDate: "2026-12-04" });

  it("nothing counts after the end date, but the history stays", () => {
    const d = data([j]);
    const now = at(9, 12, 30);
    expect(day(j, "2026-12-09", now).minutes).toBe(0);
    expect(computeSnapshot(d, now, "week", "USD", null).minutes).toBe(0);
    expect(computeSnapshot(d, now, "month", "USD", null).minutes).toBe(4 * 480);
    expect(computeSnapshot(d, now, "day", "USD", null).status).toBe("off_hours");
  });

  it("the end date itself counts (inclusive)", () => {
    expect(day(j, "2026-12-04", at(4, 21)).minutes).toBe(480);
  });

  it("an archived source leaves the calculations", () => {
    const archived = job({ archivedAt: "2026-12-05T10:00:00Z" });
    expect(computeSnapshot(data([archived]), at(9, 21), "month", "USD", null).totalCents).toBe(0);
  });
});

describe("source left out of the total (planned)", () => {
  const t1 = job({ name: "Job 1" });
  const planned = job({ name: "Planned gig", active: false, rates: [{ cents: 4000, unit: "hour", since: "2026-12-01" }] });
  const d = data([t1, planned]);
  const now = at(9, 12, 30);

  it("is not in the sum, the counted time or the widget's active sources", () => {
    const snap = computeSnapshot(d, now, "day", "USD", null);
    expect(snap.totalCents).toBe(8750);
    expect(snap.minutes).toBe(210);
    expect(snap.activeJobs.map((x) => x.name)).toEqual(["Job 1"]);
    expect(computeInsights(d, now).map((i) => i.job.name)).toEqual(["Job 1"]);
    expect(unconfirmedCurrentMonth(d, now).map((x) => x.name)).toEqual(["Job 1"]);
  });

  it("once turned on, it sums like any other source", () => {
    const on = data([t1, { ...planned, active: true }]);
    expect(computeSnapshot(on, now, "day", "USD", null).totalCents).toBe(8750 + 3.5 * 4000);
  });

  it("the per-day calculation is still available for planning (projection)", () => {
    expect(monthProjection(planned, now, indexData(d)).cents).toBe(23 * 8 * 4000);
  });

  it("does not trigger an overlap warning", () => {
    const candidate = { id: null, schedule: weekdays(MON_FRI, [9, 18]), startDate: "2026-12-01", endDate: null };
    expect(findOverlaps(candidate, [planned]).map((o) => o.jobName)).toEqual([]);
    expect(findOverlaps(candidate, [t1]).map((o) => o.jobName)).toEqual(["Job 1"]);
  });
});

describe("workday calendar", () => {
  it("an unconfirmed month uses the schedule's weekdays", () => {
    const j = job({ schedule: weekdays([1, 3, 5], [9, 18]) }); // Mon, Wed, Fri
    const draft: MonthCalendar = { jobId: j.id, month: "2026-12", workdays: [1, 2, 3], confirmedAt: null };
    const d = data([j], [], [draft]);
    const idx = indexData(d);
    expect(isWorkday(j, "2026-12-02", idx)).toBe(true); // Wednesday
    expect(isWorkday(j, "2026-12-01", idx)).toBe(false); // Tuesday, even though marked in the draft
    // 2 (Wed), 4 (Fri), 7 (Mon) in full + 9 (Wed) until 12:30
    expect(computeSnapshot(d, at(9, 12, 30), "month", "USD", null).minutes).toBe(3 * 480 + 210);
    expect(unconfirmedCurrentMonth(d, at(9, 12)).map((x) => x.id)).toEqual([j.id]);
  });

  it("an unmarked holiday in a confirmed month does not count", () => {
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
    expect(computeSnapshot(d, at(9, 12, 30), "month", "USD", null).minutes).toBe(5 * 480 + 210);
    expect(monthProjection(j, at(9, 12), indexData(d)).minutes).toBe(21 * 480);
    expect(unconfirmedCurrentMonth(d, at(9, 12))).toEqual([]);
  });
});

describe("adjustments", () => {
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

  it("overtime: an interval on a Saturday counts in real time; a duration counts in full", () => {
    const j = job();
    const d = data([j], [adj(j.id, "2026-12-05", "extra", { start: 600, end: 840 })]);
    expect(day(j, "2026-12-05", at(5, 11), d).minutes).toBe(60);
    expect(day(j, "2026-12-05", at(5, 15), d).minutes).toBe(240);
    expect(day(j, "2026-12-05", at(5, 11), d).active).toBe(true);
    const d2 = data([j], [adj(j.id, "2026-12-05", "extra", { minutes: 90 })]);
    expect(day(j, "2026-12-05", at(5, 0, 1), d2).minutes).toBe(90);
  });

  it("overtime respects the daily cap", () => {
    const j = job({ maxMinutesPerDay: 600 });
    const d = data([j], [adj(j.id, "2026-12-07", "extra", { start: 18 * 60, end: 20 * 60 })]);
    expect(day(j, "2026-12-07", at(7, 19), d).minutes).toBe(600); // 9h + 1h = 10 h (cap)
    expect(day(j, "2026-12-07", at(8, 9), d).minutes).toBe(600);
  });

  it('"Fill day" counts a day outside the calendar as a full day', () => {
    const j = job();
    const d = data([j], [adj(j.id, "2026-12-05", "fill_day", {})]);
    expect(day(j, "2026-12-05", at(5, 8), d).minutes).toBe(480);
    expect(day(j, "2026-12-05", at(5, 8), d).cents).toBe(20000);
  });

  it("removing hours by duration lowers the day's target", () => {
    const j = job();
    const d = data([j], [adj(j.id, "2026-12-09", "remove", { minutes: 240 })]);
    expect(day(j, "2026-12-09", at(9, 12, 30), d).minutes).toBe(210);
    const late = day(j, "2026-12-09", at(9, 14), d);
    expect(late.minutes).toBe(240);
    expect(late.reachedTarget).toBe(true);
    expect(day(j, "2026-12-09", at(9, 21), d).cents).toBe(10000);
  });

  it("removing hours by interval cuts that stretch out of the window", () => {
    const j = job();
    const d = data([j], [adj(j.id, "2026-12-07", "remove", { start: 13 * 60, end: 18 * 60 })]);
    expect(day(j, "2026-12-07", at(9, 12), d).minutes).toBe(240);
    const r = day(j, "2026-12-07", at(7, 14), d);
    expect(r.minutes).toBe(240);
    expect(r.active).toBe(false);
  });
});

describe("rate change mid-month", () => {
  it("past days keep the old rate", () => {
    const j = job({
      rates: [
        { cents: 3000, unit: "hour", since: "2026-12-07" },
        { cents: 2500, unit: "hour", since: "2026-12-01" },
      ],
    });
    expect(rateFor(j, "2026-12-04", indexData(data([j])))).toBe(2500);
    expect(rateFor(j, "2026-12-07", indexData(data([j])))).toBe(3000);
    expect(rateFor(j, "2026-11-01", indexData(data([j])))).toBe(2500); // before the first effective date: first rate
    const snap = computeSnapshot(data([j]), at(9, 12, 30), "month", "USD", null);
    expect(snap.totalCents).toBe(4 * 8 * 2500 + 2 * 8 * 3000 + 3.5 * 3000);
  });
});

describe("two intervals on the same day (9am–12pm and 1pm–6pm)", () => {
  const j = job({ schedule: weekdays(MON_FRI, [9, 12], [13, 18]) });

  it("lunch does not count and the widget shows off hours", () => {
    const r = day(j, "2026-12-09", at(9, 12, 30));
    expect(r.minutes).toBe(180);
    expect(r.active).toBe(false);
    expect(computeSnapshot(data([j]), at(9, 12, 30), "day", "USD", null).status).toBe("off_hours");
  });

  it("counts again in the afternoon and closes at 8 h", () => {
    expect(day(j, "2026-12-09", at(9, 14)).minutes).toBe(240);
    expect(day(j, "2026-12-09", at(9, 14)).active).toBe(true);
    expect(day(j, "2026-12-09", at(9, 18)).minutes).toBe(480);
  });

  it("repeated intervals in the same source do not count twice", () => {
    const dup = job({ schedule: [...weekdays(MON_FRI, [9, 12]), ...weekdays(MON_FRI, [10, 12])] });
    expect(day(dup, "2026-12-09", at(9, 21)).minutes).toBe(180);
  });
});

describe("USD↔BRL conversion", () => {
  it("converts both ways", () => {
    expect(convertCents(2500, "USD", "BRL", 5.4)).toBe(13500);
    expect(convertCents(13500, "BRL", "USD", 5.4)).toBeCloseTo(2500, 9);
    expect(convertCents(100, "BRL", "BRL", null)).toBe(100);
    expect(convertCents(100, "USD", "BRL", null)).toBeNull();
  });

  it("the widget sums sources in different currencies in the display currency", () => {
    const usd = job();
    const brl = job({ currency: "BRL", rates: [{ cents: 5000, unit: "hour", since: "2026-12-01" }] });
    const snap = computeSnapshot(data([usd, brl]), at(9, 12, 30), "day", "BRL", 5.4);
    expect(snap.totalCents).toBeCloseTo(8750 * 5.4 + 5000 * 3.5, 6);
    expect(snap.activeCentsPerMinute).toBeCloseTo((2500 * 5.4 + 5000) / 60, 6);
    expect(snap.missingRate).toBe(false);
  });

  it("without an exchange rate, the source in another currency is left out and the snapshot flags it", () => {
    const usd = job();
    const brl = job({ currency: "BRL", rates: [{ cents: 5000, unit: "hour", since: "2026-12-01" }] });
    const snap = computeSnapshot(data([usd, brl]), at(9, 12, 30), "day", "BRL", null);
    expect(snap.totalCents).toBe(5000 * 3.5);
    expect(snap.missingRate).toBe(true);
  });

  it("the table's total row sums the sources in the display currency", () => {
    const usd = job();
    const brl = job({ currency: "BRL", rates: [{ cents: 5000, unit: "hour", since: "2026-12-01" }] });
    const insights = computeInsights(data([usd, brl]), at(9, 12, 30));
    const [a, b] = insights;
    const t = sumInsights(insights, "BRL", 5.4);
    expect(t.centsPerMinute).toBeCloseTo(a.centsPerMinute * 5.4 + b.centsPerMinute, 6);
    expect(t.dayCents).toBeCloseTo(a.dayCents * 5.4 + b.dayCents, 6);
    expect(t.projectionCents).toBeCloseTo(a.projection.cents * 5.4 + b.projection.cents, 6);
    expect(t.missingRate).toBe(false);
  });

  it("without an exchange rate, the total leaves out the source in another currency", () => {
    const usd = job();
    const brl = job({ currency: "BRL", rates: [{ cents: 5000, unit: "hour", since: "2026-12-01" }] });
    const insights = computeInsights(data([usd, brl]), at(9, 12, 30));
    const t = sumInsights(insights, "BRL", null);
    expect(t.dayCents).toBeCloseTo(insights[1].dayCents, 6);
    expect(t.missingRate).toBe(true);
  });
});

describe("payment and projection", () => {
  it("monthly and biweekly pay dates", () => {
    expect(payDatesInMonth(job({ payDay: 31 }), "2027-02")).toEqual(["2027-02-28"]);
    expect(payDatesInMonth(job({ payCycle: "biweekly", payDay: 15 }), "2026-12")).toEqual(["2026-12-15", "2026-12-31"]);
    expect(payDatesInMonth(job({ payCycle: "biweekly", payDay: 5 }), "2026-12")).toEqual(["2026-12-05", "2026-12-20"]);
  });

  it("last and next payment", () => {
    const j = job({ payCycle: "biweekly", payDay: 15 });
    expect(lastPayDateBefore(j, "2026-12-09")).toBe("2026-11-30");
    expect(nextPayDate(j, "2026-12-09")).toBe("2026-12-15");
    expect(nextPayDate(j, "2026-12-15")).toBe("2026-12-15");
    expect(lastPayDateBefore(j, "2026-12-16")).toBe("2026-12-15");
  });

  it("month projection = workdays × hours per day (capped at the max) × rate", () => {
    const j = job();
    expect(monthProjection(j, at(9, 12), indexData(data([j]))).cents).toBe(23 * 8 * 2500);
    const [insight] = computeInsights(data([j]), at(9, 12, 30));
    expect(insight.centsPerMinute).toBeCloseTo(2500 / 60, 9);
    expect(insight.dayCents).toBe(20000);
    expect(insight.today.cents).toBe(8750);
  });

  it("sumJobRange ignores days before the start and after today", () => {
    const j = job({ startDate: "2026-12-08" });
    expect(sumJobRange(j, { from: "2026-12-01", to: "2026-12-31" }, at(9, 21), indexData(data([j]))).minutes).toBe(960);
  });
});

describe("monthly salary", () => {
  // December 2026 has 23 weekdays: 23 × 8 h = 184 h.
  const salary = (over: Partial<Job> = {}) =>
    job({ rates: [{ cents: 920000, unit: "month", since: "2026-12-01" }], ...over });

  it("spreads the salary over the month's planned hours", () => {
    const j = salary();
    const index = indexData(data([j]));
    expect(monthPlannedMinutes(j, "2026-12", index)).toBe(184 * 60);
    expect(rateFor(j, "2026-12-09", index)).toBe(5000);
    const [i] = computeInsights(data([j]), at(9, 12));
    expect(i.centsPerHour).toBe(5000);
    expect(i.centsPerMinute).toBeCloseTo(5000 / 60, 9);
    expect(i.dayCents).toBe(40000);
  });

  it("counts in real time like an hourly source", () => {
    const j = salary();
    const snap = computeSnapshot(data([j]), at(9, 12, 30), "day", "USD", null);
    expect(snap.totalCents).toBe(17500);
    expect(snap.activeCentsPerMinute).toBeCloseTo(5000 / 60, 9);
  });

  it("the finished month adds up to the salary, whatever the number of workdays", () => {
    const j = salary({ startDate: "2026-01-01", rates: [{ cents: 777777, unit: "month", since: "2026-01-01" }] });
    const index = indexData(data([j]));
    for (const month of [2, 3, 11, 12]) {
      expect(monthProjection(j, at(1, 12, 0, month), index).cents).toBeCloseTo(777777, 4);
    }
  });

  it("a holiday in the confirmed month raises the hour and keeps the salary", () => {
    const j = salary();
    const workdays = [1, 2, 3, 4, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24, 28, 29];
    const d = data([j], [], [{ jobId: j.id, month: "2026-12", workdays, confirmedAt: "x" }]);
    const index = indexData(d);
    expect(rateFor(j, "2026-12-09", index)).toBe(920000 / 160);
    expect(monthProjection(j, at(9, 12), index).cents).toBeCloseTo(920000, 4);
  });

  it("overtime adds to the salary and removed hours reduce it", () => {
    const j = salary({ maxMinutesPerDay: 10 * 60, schedule: weekdays(MON_FRI, [9, 17]) });
    const adj = (kind: Adjustment["kind"]): Adjustment => ({
      id: 1, jobId: j.id, date: "2026-12-09", kind, start: null, end: null, minutes: 60,
    });
    const projection = (a: Adjustment) => monthProjection(j, at(9, 12), indexData(data([j], [a]))).cents;
    expect(projection(adj("extra"))).toBeCloseTo(925000, 4);
    expect(projection(adj("remove"))).toBeCloseTo(915000, 4);
  });

  it("a source starting mid-month earns a proportional salary", () => {
    // Dec 16 to 31: 12 of the 23 weekdays.
    const j = salary({ startDate: "2026-12-16" });
    expect(monthProjection(j, at(16, 12), indexData(data([j]))).cents).toBeCloseTo(12 * 40000, 4);
  });

  it("shifts of different lengths and the daily cap enter the planned hours", () => {
    const j = salary({ schedule: [...weekdays([1, 2, 3, 4], [9, 18]), ...weekdays([5], [9, 13])] });
    // 19 days from Monday to Thursday (9 h, capped at 8 h) and 4 Fridays of 4 h.
    expect(monthPlannedMinutes(j, "2026-12", indexData(data([j])))).toBe((19 * 8 + 4 * 4) * 60);
  });

  it("switching from hourly to monthly keeps the earlier days on the hourly rate", () => {
    const j = salary({
      rates: [
        { cents: 2500, unit: "hour", since: "2026-12-01" },
        { cents: 920000, unit: "month", since: "2026-12-10" },
      ],
    });
    const index = indexData(data([j]));
    expect(rateFor(j, "2026-12-09", index)).toBe(2500);
    expect(rateFor(j, "2026-12-10", index)).toBe(5000);
  });

  it("without workdays to spread over: uses the schedule, and zero when there is none", () => {
    const j = salary();
    const empty = data([j], [], [{ jobId: j.id, month: "2026-12", workdays: [], confirmedAt: "x" }]);
    expect(rateFor(j, "2026-12-09", indexData(empty))).toBe(5000);
    const none = salary({ schedule: [] });
    expect(rateFor(none, "2026-12-09", indexData(data([none])))).toBe(0);
  });
});
