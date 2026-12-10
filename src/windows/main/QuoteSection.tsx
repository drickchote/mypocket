import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ExchangeQuote } from "@/db/repo";
import { formatDateTime, formatMoney } from "@/lib/format";
import { refreshQuote } from "@/lib/quote";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

export function QuoteSection({ quote }: { quote: ExchangeQuote | null }) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);

  async function update() {
    setLoading(true);
    try {
      const q = await refreshQuote();
      toast.success(t.quote.updated(formatMoney(q.value * 100, "BRL", 4)));
    } catch {
      toast.error(
        quote
          ? t.quote.offlineWithSaved(formatDateTime(quote.fetchedAt))
          : t.quote.offlineNoSaved,
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border bg-card px-3 py-2.5">
      <div className="min-w-0 text-xs">
        {quote ? (
          <>
            <p className="text-sm">
              US$ 1 = <span className="text-money tabular">{formatMoney(quote.value * 100, "BRL", 4)}</span>
            </p>
            <p className="text-muted-foreground">
              {t.quote.fetched(quote.source, formatDateTime(quote.fetchedAt))}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">{t.quote.none}</p>
        )}
      </div>
      <Button variant="outline" size="sm" disabled={loading} onClick={() => void update()}>
        <RefreshCw className={cn(loading && "animate-spin")} /> {t.quote.update}
      </Button>
    </div>
  );
}
