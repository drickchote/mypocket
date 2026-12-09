import { invoke } from "@tauri-apps/api/core";
import { insertQuote, type ExchangeQuote } from "@/db/repo";

/** Depois de uma falha, espera este tempo antes de tentar de novo (sem internet, API fora do ar). */
export const RETRY_AFTER_FAILURE_MS = 5 * 60_000;

/** A cotação precisa ser buscada de novo? */
export function isQuoteDue(fetchedAtIso: string | null, intervalMin: number, nowMs: number): boolean {
  if (!fetchedAtIso) return true;
  const fetched = Date.parse(fetchedAtIso);
  if (Number.isNaN(fetched)) return true;
  return nowMs - fetched >= intervalMin * 60_000;
}

/** Busca a cotação pelo comando Rust (nunca pelo fetch do webview) e grava no banco. */
export async function refreshQuote(): Promise<ExchangeQuote> {
  const q = await invoke<{ value: number; source: string }>("fetch_usd_brl");
  const quote: ExchangeQuote = { value: q.value, source: q.source, fetchedAt: new Date().toISOString() };
  await insertQuote(quote);
  return quote;
}
