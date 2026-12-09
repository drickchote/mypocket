import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatMoney,
  formatWeekdays,
  overlapMessage,
  parseMoneyInput,
} from "./format";

describe("formatação pt-BR", () => {
  it("dinheiro arredonda só na exibição", () => {
    expect(formatMoney(8750, "USD").replace(/\s/g, " ")).toBe("US$ 87,50");
    expect(formatMoney(2500 / 60, "USD").replace(/\s/g, " ")).toBe("US$ 0,42");
    expect(formatMoney(123456.4, "BRL").replace(/\s/g, " ")).toBe("R$ 1.234,56");
  });

  it("duração", () => {
    expect(formatDuration(341)).toBe("5 h 41 min");
    expect(formatDuration(480)).toBe("8 h");
    expect(formatDuration(0.7)).toBe("0 min");
  });

  it("dias da semana", () => {
    expect(formatWeekdays([1, 2, 3, 4, 5])).toBe("seg–sex");
    expect(formatWeekdays([1, 3, 5])).toBe("seg, qua, sex");
    expect(formatWeekdays([0, 6])).toBe("sáb, dom");
    expect(formatWeekdays([1, 2, 3, 5])).toBe("seg–qua, sex");
  });

  it("aviso de sobreposição", () => {
    expect(
      overlapMessage([
        { jobId: 1, jobName: "Trabalho 1", groups: [{ weekdays: [1, 2, 3, 4, 5], ranges: [{ start: 540, end: 720 }] }] },
      ]),
    ).toBe("Este horário coincide com Trabalho 1 em seg–sex, 9h–12h. Os dois serão contados ao mesmo tempo.");
  });

  it("entrada de dinheiro", () => {
    expect(parseMoneyInput("25,50")).toBe(2550);
    expect(parseMoneyInput("1.234,56")).toBe(123456);
    expect(parseMoneyInput("17.5")).toBe(1750);
    expect(parseMoneyInput("abc")).toBeNull();
  });
});
