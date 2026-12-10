import NumberFlow from "@number-flow/react";
import { AlertTriangle } from "lucide-react";
import { convertCents } from "@/core/currency";
import { computeInsights, computeSnapshot, sumInsights, unconfirmedCurrentMonth } from "@/core/snapshot";
import type { CoreData, Currency } from "@/core/types";
import type { ExchangeQuote } from "@/db/repo";
import {
  centsToUnits,
  formatDate,
  formatDateTime,
  formatDuration,
  formatMoney,
} from "@/lib/format";
import { useI18n } from "@/i18n/useI18n";
import { cn } from "@/lib/utils";

/** Shows the display currency when it can convert; otherwise, the source's currency. */
function money(cents: number, from: Currency, to: Currency, usdBrl: number | null): string {
  const converted = convertCents(cents, from, to, usdBrl);
  return converted === null ? formatMoney(cents, from) : formatMoney(converted, to);
}

export function Summary({
  data,
  now,
  currency,
  quote,
}: {
  data: CoreData;
  now: Date;
  currency: Currency;
  quote: ExchangeQuote | null;
}) {
  const { t, locale } = useI18n();
  const usdBrl = quote?.value ?? null;
  const snap = computeSnapshot(data, now, "day", currency, usdBrl);
  const insights = computeInsights(data, now);
  const totals = insights.length > 1 ? sumInsights(insights, currency, usdBrl) : null;
  const unconfirmed = unconfirmedCurrentMonth(data, now);
  const perHour = snap.activeCentsPerMinute * 60;

  return (
    <section className="rounded-2xl border bg-card p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.summary.title}</p>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
            snap.status === "working" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
          )}
        >
          {t.status[snap.status]}
        </span>
      </div>
      <NumberFlow
        className="block text-4xl font-semibold text-money tabular"
        value={centsToUnits(snap.totalCents)}
        locales={locale}
        format={{ style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }}
      />
      <p className="text-sm text-muted-foreground">
        {snap.activeJobs.length ? (
          <>
            {t.summary.minuteWorth} <span className="text-foreground">{formatMoney(snap.activeCentsPerMinute, currency)}</span>{" "}
            · {t.summary.hourWorth} <span className="text-foreground">{formatMoney(perHour, currency)}</span>
          </>
        ) : (
          t.summary.noneCounting
        )}
        {" · "}
        {formatDuration(snap.minutes)} {t.periods.suffix.day}
      </p>
      {snap.missingRate && (
        <p className="mt-1 text-xs text-warning">
          {t.summary.missingRate}
        </p>
      )}

      {insights.length > 0 && (
        <div className="mt-3 overflow-hidden rounded-xl border">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-2 py-1.5 text-left font-medium">{t.common.source}</th>
                <th className="px-2 py-1.5 text-right font-medium">{t.summary.columns.minute}</th>
                <th className="px-2 py-1.5 text-right font-medium">{t.summary.columns.day}</th>
                <th className="px-2 py-1.5 text-right font-medium">{t.summary.columns.untilPayday}</th>
                <th className="px-2 py-1.5 text-right font-medium">{t.summary.columns.projection}</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {insights.map((i) => (
                <tr key={i.job.id} className="border-t">
                  <td className="max-w-24 truncate px-2 py-1.5">
                    <span className="mr-1.5 inline-block size-2 rounded-full" style={{ background: i.job.color }} />
                    {i.job.name}
                  </td>
                  <td className="px-2 py-1.5 text-right">{money(i.centsPerMinute, i.job.currency, currency, usdBrl)}</td>
                  <td className="px-2 py-1.5 text-right">{money(i.dayCents, i.job.currency, currency, usdBrl)}</td>
                  <td className="px-2 py-1.5 text-right" title={t.summary.sinceTitle(formatDate(i.accumulated.from))}>
                    <span className="text-money">{money(i.accumulated.cents, i.job.currency, currency, usdBrl)}</span>
                    <span className="block text-[10px] text-muted-foreground">
                      {t.summary.pays(formatDate(i.accumulated.nextPayDate, "dayMonth"))}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-right">{money(i.projection.cents, i.job.currency, currency, usdBrl)}</td>
                </tr>
              ))}
            </tbody>
            {totals && (
              <tfoot className="tabular border-t bg-muted/40 font-semibold">
                <tr title={totals.missingRate ? t.summary.totalMissingRate : undefined}>
                  <td className="px-2 py-1.5">{t.summary.total}</td>
                  <td className="px-2 py-1.5 text-right">{formatMoney(totals.centsPerMinute, currency)}</td>
                  <td className="px-2 py-1.5 text-right">{formatMoney(totals.dayCents, currency)}</td>
                  <td className="px-2 py-1.5 text-right text-money">{formatMoney(totals.accumulatedCents, currency)}</td>
                  <td className="px-2 py-1.5 text-right">{formatMoney(totals.projectionCents, currency)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span>
          {quote
            ? t.summary.quote(formatMoney(quote.value * 100, "BRL", 4), quote.source, formatDateTime(quote.fetchedAt))
            : t.summary.noQuote}
        </span>
        {unconfirmed.length > 0 && (
          <span className="flex items-center gap-1 text-warning">
            <AlertTriangle className="size-3" />
            {t.summary.unconfirmed(unconfirmed.map((j) => j.name).join(", "))}
          </span>
        )}
      </div>
    </section>
  );
}
