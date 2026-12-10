import { useEffect, useRef } from "react";
import type { ExchangeQuote } from "@/db/repo";
import { isQuoteDue, refreshQuote, RETRY_AFTER_FAILURE_MS } from "@/lib/quote";

/**
 * Fetches the exchange rate at the configured interval (default 1 h). Runs only in the main window,
 * which exists (hidden) for the app's whole lifetime. Offline, the last saved rate applies.
 */
export function useQuoteScheduler(quote: ExchangeQuote | null | undefined, intervalMin: number | undefined) {
  const lastFailure = useRef(0);
  const busy = useRef(false);
  const fetchedAt = quote?.fetchedAt ?? null;
  const ready = quote !== undefined && intervalMin !== undefined;

  useEffect(() => {
    if (!ready) return;
    const check = async () => {
      const now = Date.now();
      if (busy.current || now - lastFailure.current < RETRY_AFTER_FAILURE_MS) return;
      if (!isQuoteDue(fetchedAt, intervalMin!, now)) return;
      busy.current = true;
      try {
        await refreshQuote();
      } catch (err) {
        lastFailure.current = Date.now();
        console.warn("Exchange rate unavailable; using the last saved one.", err);
      } finally {
        busy.current = false;
      }
    };
    void check();
    const timer = setInterval(() => void check(), 60_000);
    return () => clearInterval(timer);
  }, [ready, fetchedAt, intervalMin]);
}
