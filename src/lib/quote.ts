import { invoke } from "@tauri-apps/api/core";
import { insertQuote, type ExchangeQuote } from "@/db/repo";

/** After a failure, wait this long before trying again (offline, API down). */
export const RETRY_AFTER_FAILURE_MS = 5 * 60_000;

/** Does the exchange rate need to be fetched again? */
export function isQuoteDue(fetchedAtIso: string | null, intervalMin: number, nowMs: number): boolean {
  if (!fetchedAtIso) return true;
  const fetched = Date.parse(fetchedAtIso);
  if (Number.isNaN(fetched)) return true;
  return nowMs - fetched >= intervalMin * 60_000;
}

/** Fetches the exchange rate via the Rust command (never the webview's fetch) and stores it. */
export async function refreshQuote(): Promise<ExchangeQuote> {
  const q = await invoke<{ value: number; source: string }>("fetch_usd_brl");
  const quote: ExchangeQuote = { value: q.value, source: q.source, fetchedAt: new Date().toISOString() };
  await insertQuote(quote);
  return quote;
}
