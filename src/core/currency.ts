import type { Currency } from "./types";

/**
 * Converts cents between USD and BRL. `usdBrl` = how many reais 1 dollar is worth.
 * Returns null if a conversion is needed and there is no exchange rate.
 */
export function convertCents(
  cents: number,
  from: Currency,
  to: Currency,
  usdBrl: number | null,
): number | null {
  if (from === to) return cents;
  if (usdBrl === null || !(usdBrl > 0)) return null;
  return from === "USD" ? cents * usdBrl : cents / usdBrl;
}
