import { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { MonthNav } from "@/components/MonthNav";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { defaultWorkdays, indexData, isJobActiveOn, rateFor, scheduleWeekdays, computeJobFullDay } from "@/core/day";
import { convertCents } from "@/core/currency";
import { dayOfMonth, monthDays, toDateKey, toMonthKey, weekdayOf } from "@/core/time";
import type { CoreData, Currency } from "@/core/types";
import { nowIso } from "@/db/database";
import { saveCalendar } from "@/db/repo";
import { formatDateTime, formatMoney, WEEK_ORDER, WEEKDAY_SHORT } from "@/lib/format";
import { cn } from "@/lib/utils";

export function CalendarTab({
  data,
  now,
  currency,
  usdBrl,
}: {
  data: CoreData;
  now: Date;
  currency: Currency;
  usdBrl: number | null;
}) {
  const jobs = data.jobs.filter((j) => !j.archivedAt && scheduleWeekdays(j).length > 0);
  const [jobId, setJobId] = useState<number | null>(jobs[0]?.id ?? null);
  const [month, setMonth] = useState(() => toMonthKey(now));
  const job = jobs.find((j) => j.id === jobId) ?? jobs[0];

  if (!job) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Cadastre uma fonte de receita com horário para controlar os dias úteis.
      </p>
    );
  }

  const days = monthDays(month);
  const cal = data.calendars.find((c) => c.jobId === job.id && c.month === month);
  const schedDays = new Set(scheduleWeekdays(job));
  const marked = new Set(cal ? cal.workdays : defaultWorkdays(job, month, days));
  const confirmed = Boolean(cal?.confirmedAt);
  const isCurrent = month === toMonthKey(now);
  const today = toDateKey(now);

  // Projeção com o calendário como está na tela (como se estivesse confirmado).
  const preview: CoreData = {
    ...data,
    calendars: [
      ...data.calendars.filter((c) => !(c.jobId === job.id && c.month === month)),
      { jobId: job.id, month, workdays: [...marked], confirmedAt: "preview" },
    ],
  };
  const idx = indexData(preview);
  let projection = 0;
  for (const d of days) projection += computeJobFullDay(job, d, idx).cents;
  const projectionDisplay = convertCents(projection, job.currency, currency, usdBrl);
  const workdayCount = days.filter((d) => marked.has(dayOfMonth(d)) && isJobActiveOn(job, d)).length;

  async function toggle(day: number) {
    const next = new Set(marked);
    if (next.has(day)) next.delete(day);
    else next.add(day);
    try {
      await saveCalendar(job.id, month, [...next], cal?.confirmedAt ?? null);
    } catch (err) {
      toast.error(String(err));
    }
  }

  const leading = WEEK_ORDER.indexOf(weekdayOf(days[0]));

  return (
    <div className="flex flex-col gap-3 pb-4">
      <Select value={String(job.id)} onValueChange={(v) => setJobId(Number(v))}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {jobs.map((j) => (
            <SelectItem key={j.id} value={String(j.id)}>
              {j.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <MonthNav month={month} onChange={setMonth} />

      {confirmed ? (
        <p className="flex items-center gap-1.5 text-xs text-primary">
          <CheckCircle2 className="size-3.5" /> Mês confirmado em {formatDateTime(cal!.confirmedAt!)}
        </p>
      ) : (
        <p className="flex items-center gap-1.5 text-xs text-warning">
          <AlertTriangle className="size-3.5" />
          Mês não confirmado: conta pelos dias da semana do horário
          {isCurrent ? "." : " (pode ser corrigido depois)."}
        </p>
      )}

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEK_ORDER.map((wd) => (
          <span key={wd} className="text-[11px] text-muted-foreground">
            {WEEKDAY_SHORT[wd]}
          </span>
        ))}
        {Array.from({ length: leading }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {days.map((d) => {
          const n = dayOfMonth(d);
          const selectable = schedDays.has(weekdayOf(d));
          const on = selectable && marked.has(n);
          const outside = !isJobActiveOn(job, d);
          return (
            <button
              key={d}
              type="button"
              disabled={!selectable}
              onClick={() => void toggle(n)}
              title={selectable ? (on ? "Dia útil (clique para desmarcar)" : "Folga/feriado (clique para marcar)") : "Sem horário neste dia da semana"}
              className={cn(
                "relative h-9 rounded-md border text-sm tabular transition",
                on ? "border-primary/50 bg-primary/15 text-primary" : "border-transparent text-muted-foreground",
                selectable && !on && "border-border line-through decoration-destructive/70 hover:bg-muted",
                !selectable && "opacity-40",
                outside && "opacity-30",
                d === today && "ring-1 ring-foreground/60",
              )}
            >
              {n}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        {workdayCount} dias úteis · {formatMoney(rateFor(job, days[0]), job.currency)}/h · projeção{" "}
        <span className="text-money">
          {projectionDisplay === null ? formatMoney(projection, job.currency) : formatMoney(projectionDisplay, currency)}
        </span>
      </p>

      <div className="flex gap-2">
        {confirmed ? (
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => void saveCalendar(job.id, month, [...marked], null)}
          >
            Desfazer confirmação
          </Button>
        ) : (
          <Button className="flex-1" onClick={() => void saveCalendar(job.id, month, [...marked], nowIso())}>
            Confirmar mês
          </Button>
        )}
      </div>
    </div>
  );
}
