import type { Currency } from "./types";

/**
 * Converte centavos entre USD e BRL. `usdBrl` = quantos reais vale 1 dólar.
 * Devolve null se a conversão for necessária e não houver cotação.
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
