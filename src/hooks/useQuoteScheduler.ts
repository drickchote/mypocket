import { useEffect, useRef } from "react";
import type { ExchangeQuote } from "@/db/repo";
import { isQuoteDue, refreshQuote, RETRY_AFTER_FAILURE_MS } from "@/lib/quote";

/**
 * Busca a cotação no intervalo configurado (padrão 1 h). Roda só na janela principal, que existe
 * (oculta) durante toda a vida do app. Sem internet, vale a última cotação salva.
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
        console.warn("Cotação indisponível; usando a última salva.", err);
      } finally {
        busy.current = false;
      }
    };
    void check();
    const timer = setInterval(() => void check(), 60_000);
    return () => clearInterval(timer);
  }, [ready, fetchedAt, intervalMin]);
}
