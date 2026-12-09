import { describe, expect, it } from "vitest";
import { isQuoteDue } from "./quote";

describe("agendamento da cotação", () => {
  const t0 = Date.parse("2026-12-09T12:00:00Z");

  it("busca quando nunca buscou", () => {
    expect(isQuoteDue(null, 60, t0)).toBe(true);
  });

  it("respeita o intervalo configurado", () => {
    expect(isQuoteDue("2026-12-09T11:30:00Z", 60, t0)).toBe(false);
    expect(isQuoteDue("2026-12-09T11:00:00Z", 60, t0)).toBe(true);
    expect(isQuoteDue("2026-12-09T11:50:00Z", 5, t0)).toBe(true);
  });
});
