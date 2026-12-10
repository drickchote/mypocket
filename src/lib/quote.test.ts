import { describe, expect, it } from "vitest";
import { isQuoteDue } from "./quote";

describe("exchange rate scheduling", () => {
  const t0 = Date.parse("2026-12-09T12:00:00Z");

  it("fetches when it never fetched", () => {
    expect(isQuoteDue(null, 60, t0)).toBe(true);
  });

  it("respects the configured interval", () => {
    expect(isQuoteDue("2026-12-09T11:30:00Z", 60, t0)).toBe(false);
    expect(isQuoteDue("2026-12-09T11:00:00Z", 60, t0)).toBe(true);
    expect(isQuoteDue("2026-12-09T11:50:00Z", 5, t0)).toBe(true);
  });
});
