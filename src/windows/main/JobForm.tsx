import { useMemo, useState } from "react";
import { ArrowLeft, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { DateInput, TimeInput } from "@/components/DateTimeInputs";
import { Field } from "@/components/Field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { rateFor, scheduleRangesFor, scheduleWeekdays } from "@/core/day";
import { findOverlaps, type Overlap } from "@/core/overlap";
import { formatClock, isValidDateKey, parseClock, toDateKey } from "@/core/time";
import type { CoreData, Currency, Job, PayCycle, ScheduleInterval } from "@/core/types";
import { deleteRate, saveJob, type JobInput } from "@/db/repo";
import {
  centsToInput,
  formatDate,
  formatMoney,
  overlapMessage,
  parseMoneyInput,
  WEEK_ORDER,
  WEEKDAY_SHORT,
} from "@/lib/format";
import { JOB_COLORS } from "@/lib/jobText";
import { cn } from "@/lib/utils";

interface FormState {
  name: string;
  color: string;
  currency: Currency;
  rate: string;
  rateSince: string;
  startDate: string;
  endDate: string;
  payCycle: PayCycle;
  payDay: string;
  maxHours: string;
  weekdays: number[];
  intervals: { start: string; end: string }[];
}

type Errors = Partial<Record<keyof FormState | "schedule", string>>;

function initialState(job: Job | null, today: string, usedColors: string[]): FormState {
  if (!job) {
    return {
      name: "",
      color: JOB_COLORS.find((c) => !usedColors.includes(c)) ?? JOB_COLORS[0],
      currency: "USD",
      rate: "",
      rateSince: today,
      startDate: today,
      endDate: "",
      payCycle: "mensal",
      payDay: "31",
      maxHours: "8",
      weekdays: [1, 2, 3, 4, 5],
      intervals: [{ start: "09:00", end: "18:00" }],
    };
  }
  const weekdays = scheduleWeekdays(job);
  const ranges = weekdays.length ? scheduleRangesFor(job, weekdays[0]) : [];
  return {
    name: job.name,
    color: job.color,
    currency: job.currency,
    rate: centsToInput(rateFor(job, today)),
    rateSince: today,
    startDate: job.startDate,
    endDate: job.endDate ?? "",
    payCycle: job.payCycle,
    payDay: String(job.payDay),
    maxHours: String(job.maxMinutesPerDay / 60).replace(".", ","),
    weekdays,
    intervals: ranges.length
      ? ranges.map((r) => ({ start: formatClock(r.start), end: formatClock(r.end) }))
      : [{ start: "09:00", end: "18:00" }],
  };
}

function validate(s: FormState): { errors: Errors; input?: Omit<JobInput, "id" | "rate"> & { cents: number } } {
  const errors: Errors = {};
  if (!s.name.trim()) errors.name = "Informe um nome.";
  const cents = parseMoneyInput(s.rate);
  if (cents === null) errors.rate = "Use um valor como 25,00.";
  if (!isValidDateKey(s.startDate)) errors.startDate = "Data inválida.";
  if (s.endDate && !isValidDateKey(s.endDate)) errors.endDate = "Data inválida.";
  else if (s.endDate && s.endDate < s.startDate) errors.endDate = "O fim deve ser depois do início.";
  if (!isValidDateKey(s.rateSince)) errors.rateSince = "Data inválida.";
  const payDay = Number(s.payDay);
  const maxDay = s.payCycle === "quinzenal" ? 15 : 31;
  if (!Number.isInteger(payDay) || payDay < 1 || payDay > maxDay) errors.payDay = `Entre 1 e ${maxDay}.`;
  const maxHours = Number(s.maxHours.replace(",", "."));
  if (!(maxHours > 0 && maxHours <= 24)) errors.maxHours = "Entre 0 e 24 horas.";

  const schedule: ScheduleInterval[] = [];
  if (!s.weekdays.length) errors.schedule = "Escolha pelo menos um dia da semana.";
  else if (!s.intervals.length) errors.schedule = "Adicione pelo menos um intervalo.";
  for (const iv of s.intervals) {
    const start = parseClock(iv.start);
    const end = parseClock(iv.end);
    if (start === null || end === null || end <= start) {
      errors.schedule = "Cada intervalo precisa de início antes do fim (no mesmo dia).";
      break;
    }
    for (const weekday of s.weekdays) schedule.push({ weekday, start, end });
  }
  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    input: {
      name: s.name.trim(),
      color: s.color,
      currency: s.currency,
      startDate: s.startDate,
      endDate: s.endDate || null,
      payCycle: s.payCycle,
      payDay,
      maxMinutesPerDay: Math.round(maxHours * 60),
      schedule,
      cents: cents!,
    },
  };
}

export function JobForm({
  job,
  data,
  now,
  onDone,
}: {
  job: Job | null;
  data: CoreData;
  now: Date;
  onDone: () => void;
}) {
  const today = toDateKey(now);
  const [s, setS] = useState<FormState>(() =>
    initialState(job, today, data.jobs.map((j) => j.color)),
  );
  const [errors, setErrors] = useState<Errors>({});
  const [overlaps, setOverlaps] = useState<Overlap[] | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setS((prev) => ({ ...prev, [key]: value }));

  const currentRate = job ? rateFor(job, today) : null;
  const typedRate = parseMoneyInput(s.rate);
  const rateChanged = job !== null && typedRate !== null && typedRate !== currentRate;
  const sortedRates = useMemo(
    () => (job ? [...job.rates].sort((a, b) => (a.since < b.since ? 1 : -1)) : []),
    [job],
  );

  async function persist() {
    const { input } = validate(s);
    if (!input) return;
    const { cents, ...rest } = input;
    let since: string;
    if (!job) since = input.startDate;
    else if (rateChanged) since = s.rateSince;
    else since = [...job.rates].filter((r) => r.since <= today).sort((a, b) => (a.since < b.since ? 1 : -1))[0]?.since ?? job.rates[0]?.since ?? input.startDate;
    setSaving(true);
    try {
      await saveJob({
        ...rest,
        id: job?.id ?? null,
        rate: { centsPerHour: cents, since },
        replaceLaterRates: rateChanged,
      });
      toast.success(job ? "Fonte atualizada." : "Fonte de receita criada.");
      onDone();
    } catch (err) {
      toast.error(`Não foi possível salvar: ${String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  function submit() {
    const { errors, input } = validate(s);
    setErrors(errors);
    if (!input) return;
    const found = findOverlaps(
      { id: job?.id ?? null, schedule: input.schedule, startDate: input.startDate, endDate: input.endDate },
      data.jobs,
    );
    // A source left out of the total is not counted alongside the others: no warning.
    if (found.length && (job?.active ?? true)) setOverlaps(found);
    else void persist();
  }

  function toggleWeekday(wd: number) {
    set("weekdays", s.weekdays.includes(wd) ? s.weekdays.filter((x) => x !== wd) : [...s.weekdays, wd]);
  }

  function updateInterval(i: number, key: "start" | "end", value: string) {
    set(
      "intervals",
      s.intervals.map((iv, idx) => (idx === i ? { ...iv, [key]: value } : iv)),
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" onClick={onDone} aria-label="Voltar">
          <ArrowLeft />
        </Button>
        <h2 className="text-sm font-semibold">{job ? "Editar fonte de receita" : "Nova fonte de receita"}</h2>
      </div>

      <Field label="Nome" htmlFor="job-name" error={errors.name}>
        <Input
          id="job-name"
          autoFocus
          value={s.name}
          placeholder="Ex.: Trabalho 1, Freela, Aulas"
          onChange={(e) => set("name", e.target.value)}
        />
      </Field>

      <Field label="Cor">
        <div className="flex gap-2">
          {JOB_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Cor ${c}`}
              onClick={() => set("color", c)}
              className={cn(
                "size-6 rounded-full ring-offset-2 ring-offset-background transition",
                s.color === c ? "ring-2 ring-foreground" : "opacity-70 hover:opacity-100",
              )}
              style={{ background: c }}
            />
          ))}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Moeda da receita">
          <Select value={s.currency} onValueChange={(v) => set("currency", v as Currency)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="USD">USD (dólar)</SelectItem>
              <SelectItem value="BRL">BRL (real)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Taxa por hora" htmlFor="job-rate" error={errors.rate}>
          <Input
            id="job-rate"
            inputMode="decimal"
            value={s.rate}
            placeholder="25,00"
            onChange={(e) => set("rate", e.target.value)}
          />
        </Field>
      </div>

      {rateChanged && (
        <Field
          label="Nova taxa vigente desde"
          htmlFor="job-rate-since"
          error={errors.rateSince}
          hint="Dias anteriores continuam com a taxa antiga; taxas registradas depois desta data são substituídas."
        >
          <DateInput
            id="job-rate-since"
            value={s.rateSince}
            onChange={(v) => set("rateSince", v)}
          />
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Data de início" htmlFor="job-start" error={errors.startDate} hint="Pode ser no passado.">
          <DateInput id="job-start" value={s.startDate} onChange={(v) => set("startDate", v)} />
        </Field>
        <Field label="Data de fim (opcional)" htmlFor="job-end" error={errors.endDate}>
          <div className="flex gap-1">
            <DateInput id="job-end" value={s.endDate} onChange={(v) => set("endDate", v)} placeholder="sem data de fim" />
            {s.endDate && (
              <Button variant="ghost" size="icon" onClick={() => set("endDate", "")} aria-label="Limpar data de fim">
                <X />
              </Button>
            )}
          </div>
        </Field>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Field label="Ciclo de pagamento">
          <Select
            value={s.payCycle}
            onValueChange={(v) => {
              const cycle = v as PayCycle;
              setS((prev) => ({
                ...prev,
                payCycle: cycle,
                payDay: cycle === "quinzenal" && Number(prev.payDay) > 15 ? "15" : prev.payDay,
              }));
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mensal">Mensal</SelectItem>
              <SelectItem value="quinzenal">Quinzenal</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field
          label="Dia do pagamento"
          htmlFor="job-payday"
          error={errors.payDay}
          hint={s.payCycle === "quinzenal" ? "E 15 dias depois." : undefined}
        >
          <Input
            id="job-payday"
            type="number"
            min={1}
            max={s.payCycle === "quinzenal" ? 15 : 31}
            value={s.payDay}
            onChange={(e) => set("payDay", e.target.value)}
          />
        </Field>
        <Field label="Máx. horas/dia" htmlFor="job-max" error={errors.maxHours}>
          <Input
            id="job-max"
            inputMode="decimal"
            value={s.maxHours}
            onChange={(e) => set("maxHours", e.target.value)}
          />
        </Field>
      </div>

      <Field label="Horário de trabalho" error={errors.schedule}>
        <div className="flex gap-1">
          {WEEK_ORDER.map((wd) => (
            <button
              key={wd}
              type="button"
              onClick={() => toggleWeekday(wd)}
              className={cn(
                "h-8 flex-1 rounded-md border text-xs font-medium transition",
                s.weekdays.includes(wd)
                  ? "border-primary/60 bg-primary/15 text-primary"
                  : "border-border text-muted-foreground hover:bg-muted",
              )}
            >
              {WEEKDAY_SHORT[wd]}
            </button>
          ))}
        </div>
        <div className="mt-1 flex flex-col gap-2">
          {s.intervals.map((iv, i) => (
            <div key={i} className="flex items-center gap-2">
              <TimeInput
                aria-label="Início"
                value={iv.start}
                onChange={(v) => updateInterval(i, "start", v)}
              />
              <span className="text-muted-foreground">–</span>
              <TimeInput
                aria-label="Fim"
                value={iv.end}
                onChange={(v) => updateInterval(i, "end", v)}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remover intervalo"
                disabled={s.intervals.length === 1}
                onClick={() => set("intervals", s.intervals.filter((_, idx) => idx !== i))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => set("intervals", [...s.intervals, { start: "13:00", end: "18:00" }])}
          >
            <Plus /> Intervalo
          </Button>
        </div>
      </Field>

      {job && sortedRates.length > 0 && (
        <Field label="Histórico de taxas">
          <ul className="flex flex-col divide-y divide-border rounded-lg border">
            {sortedRates.map((r) => (
              <li key={r.since} className="flex items-center justify-between px-3 py-1.5 text-sm">
                <span className="tabular">{formatMoney(r.centsPerHour, job.currency)}/h</span>
                <span className="text-xs text-muted-foreground">desde {formatDate(r.since)}</span>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  disabled={sortedRates.length === 1}
                  aria-label="Excluir taxa"
                  onClick={async () => {
                    await deleteRate(job.id, r.since);
                  }}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </Field>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button onClick={submit} disabled={saving}>
          Salvar
        </Button>
      </div>

      <AlertDialog open={overlaps !== null} onOpenChange={(open) => !open && setOverlaps(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Horário sobreposto</AlertDialogTitle>
            <AlertDialogDescription>{overlaps ? overlapMessage(overlaps) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <Button
              onClick={() => {
                setOverlaps(null);
                void persist();
              }}
            >
              Salvar assim mesmo
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
