import { afterEach, describe, expect, it } from "vitest";
import { setLanguage } from "@/i18n/language";
import {
  centsToInput,
  formatDate,
  formatDuration,
  formatMoney,
  formatRanges,
  formatWeekdays,
  overlapMessage,
  parseMoneyInput,
} from "./format";

const overlap = [
  { jobId: 1, jobName: "Job 1", groups: [{ weekdays: [1, 2, 3, 4, 5], ranges: [{ start: 540, end: 720 }] }] },
];

describe("pt-BR formatting", () => {
  it("money is only rounded for display", () => {
    expect(formatMoney(8750, "USD").replace(/\s/g, " ")).toBe("US$ 87,50");
    expect(formatMoney(2500 / 60, "USD").replace(/\s/g, " ")).toBe("US$ 0,42");
    expect(formatMoney(123456.4, "BRL").replace(/\s/g, " ")).toBe("R$ 1.234,56");
  });

  it("duration", () => {
    expect(formatDuration(341)).toBe("5 h 41 min");
    expect(formatDuration(480)).toBe("8 h");
    expect(formatDuration(0.7)).toBe("0 min");
  });

  it("weekdays", () => {
    expect(formatWeekdays([1, 2, 3, 4, 5])).toBe("seg–sex");
    expect(formatWeekdays([1, 3, 5])).toBe("seg, qua, sex");
    expect(formatWeekdays([0, 6])).toBe("sáb, dom");
    expect(formatWeekdays([1, 2, 3, 5])).toBe("seg–qua, sex");
  });

  it("overlap warning", () => {
    expect(overlapMessage(overlap)).toBe("Este horário coincide com Job 1 em seg–sex, 9h–12h. Os dois serão contados ao mesmo tempo.");
  });

  it("money input", () => {
    expect(parseMoneyInput("25,50")).toBe(2550);
    expect(parseMoneyInput("1.234,56")).toBe(123456);
    expect(parseMoneyInput("17.5")).toBe(1750);
    expect(parseMoneyInput("abc")).toBeNull();
  });
});

describe("English formatting", () => {
  afterEach(() => setLanguage("pt-BR"));

  it("money, duration and dates", () => {
    setLanguage("en");
    expect(formatMoney(123456.4, "USD")).toBe("$1,234.56");
    expect(formatMoney(8750, "BRL")).toBe("R$87.50");
    expect(formatDuration(341)).toBe("5h 41m");
    expect(formatDuration(480)).toBe("8h");
    expect(formatDate("2026-12-09")).toBe("12/09/2026");
    expect(formatDate("2026-12-09", "weekdayDayMonth")).toBe("Wed, Dec 9");
  });

  it("weekdays, hours and the overlap warning", () => {
    setLanguage("en");
    expect(formatWeekdays([1, 2, 3, 5])).toBe("Mon–Wed, Fri");
    expect(formatRanges([{ start: 540, end: 720 }, { start: 780, end: 1110 }])).toBe("9am–12pm and 1pm–6:30pm");
    expect(overlapMessage(overlap)).toBe(
      "This schedule overlaps with Job 1 on Mon–Fri, 9am–12pm. Both will be counted at the same time.",
    );
  });

  it("money input accepts both decimal separators", () => {
    setLanguage("en");
    expect(parseMoneyInput("1,234.56")).toBe(123456);
    expect(parseMoneyInput("1,234")).toBe(123400);
    expect(parseMoneyInput("25,50")).toBe(2550);
    expect(parseMoneyInput("$17.5")).toBe(1750);
    expect(centsToInput(2550)).toBe("25.50");
  });
});
