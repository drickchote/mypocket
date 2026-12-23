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
import { indexData, monthPlannedMinutes, rateEntryFor, rateFor, scheduleRangesFor, scheduleWeekdays } from "@/core/day";
import { findOverlaps, type Overlap } from "@/core/overlap";
import { formatClock, isValidDateKey, monthOf, parseClock, toDateKey } from "@/core/time";
import type { CoreData, Currency, Job, PayCycle, RateUnit, ScheduleInterval } from "@/core/types";
import { deleteRate, saveJob, type JobInput } from "@/db/repo";
import { messages } from "@/i18n/language";
import { useI18n } from "@/i18n/useI18n";
import {
  centsToInput,
  decimalSeparator,
  formatDate,
  formatDuration,
  formatMoney,
  overlapMessage,
  parseMoneyInput,
  WEEK_ORDER,
  weekdayNames,
} from "@/lib/format";
import { JOB_COLORS } from "@/lib/jobText";
import { cn } from "@/lib/utils";

interface FormState {
  name: string;
  color: string;
  currency: Currency;
  rateUnit: RateUnit;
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

/** Example amounts (cents) for the placeholder and the error message. */
const RATE_EXAMPLE: Record<RateUnit, number> = { hour: 2500, month: 500000 };

type Errors = Partial<Record<keyof FormState | "schedule", string>>;

function initialState(job: Job | null, today: string, usedColors: string[]): FormState {
  if (!job) {
    return {
      name: "",
      color: JOB_COLORS.find((c) => !usedColors.includes(c)) ?? JOB_COLORS[0],
      currency: "USD",
      rateUnit: "hour",
      rate: "",
      rateSince: today,
      startDate: today,
      endDate: "",
      payCycle: "monthly",
      payDay: "31",
      maxHours: "8",
      weekdays: [1, 2, 3, 4, 5],
      intervals: [{ start: "09:00", end: "18:00" }],
    };
  }
  const weekdays = scheduleWeekdays(job);
  const rate = rateEntryFor(job, today);
  const ranges = weekdays.length ? scheduleRangesFor(job, weekdays[0]) : [];
  return {
    name: job.name,
    color: job.color,
    currency: job.currency,
    rateUnit: rate?.unit ?? "hour",
    rate: centsToInput(rate?.cents ?? 0),
    rateSince: today,
    startDate: job.startDate,
    endDate: job.endDate ?? "",
    payCycle: job.payCycle,
    payDay: String(job.payDay),
    maxHours: String(job.maxMinutesPerDay / 60).replace(".", decimalSeparator()),
    weekdays,
    intervals: ranges.length
      ? ranges.map((r) => ({ start: formatClock(r.start), end: formatClock(r.end) }))
      : [{ start: "09:00", end: "18:00" }],
  };
}

function parseMaxHours(text: string): number | null {
  const hours = Number(text.replace(",", "."));
  return hours > 0 && hours <= 24 ? hours : null;
}

/** The marked weekdays × the typed intervals. Null if some interval is invalid. */
function parseSchedule(s: FormState): ScheduleInterval[] | null {
  const schedule: ScheduleInterval[] = [];
  for (const iv of s.intervals) {
    const start = parseClock(iv.start);
    const end = parseClock(iv.end);
    if (start === null || end === null || end <= start) return null;
    for (const weekday of s.weekdays) schedule.push({ weekday, start, end });
  }
  return schedule;
}

/** What a monthly salary is worth per hour and minute this month, with the values typed so far. */
function monthlyPreview(s: FormState, job: Job | null, data: CoreData, today: string): string | null {
  const cents = parseMoneyInput(s.rate);
  const maxHours = parseMaxHours(s.maxHours);
  const schedule = parseSchedule(s);
  if (s.rateUnit !== "month" || cents === null || maxHours === null || !schedule) return null;
  const draft: Job = {
    id: job?.id ?? -1, // keeps the source's confirmed calendar
    name: s.name,
    color: s.color,
    currency: s.currency,
    startDate: today,
    endDate: null,
    payCycle: s.payCycle,
    payDay: 1,
    maxMinutesPerDay: Math.round(maxHours * 60),
    archivedAt: null,
    active: true,
    rates: [{ cents, unit: "month", since: today }],
    schedule,
  };
  const index = indexData(data);
  const minutes = monthPlannedMinutes(draft, monthOf(today), index);
  if (minutes === 0) return null;
  const perHour = rateFor(draft, today, index);
  return messages().jobForm.monthlyPreview(
    formatMoney(perHour, s.currency),
    formatMoney(perHour / 60, s.currency),
    formatDuration(minutes),
  );
}

function validate(s: FormState): { errors: Errors; input?: Omit<JobInput, "id" | "rate"> & { cents: number } } {
  const t = messages();
  const errors: Errors = {};
  if (!s.name.trim()) errors.name = t.jobForm.nameRequired;
  const cents = parseMoneyInput(s.rate);
  if (cents === null) errors.rate = t.jobForm.rateFormat(centsToInput(RATE_EXAMPLE[s.rateUnit]));
  if (!isValidDateKey(s.startDate)) errors.startDate = t.common.invalidDate;
  if (s.endDate && !isValidDateKey(s.endDate)) errors.endDate = t.common.invalidDate;
  else if (s.endDate && s.endDate < s.startDate) errors.endDate = t.jobForm.endBeforeStart;
  if (!isValidDateKey(s.rateSince)) errors.rateSince = t.common.invalidDate;
  const payDay = Number(s.payDay);
  const maxDay = s.payCycle === "biweekly" ? 15 : 31;
  if (!Number.isInteger(payDay) || payDay < 1 || payDay > maxDay) errors.payDay = t.jobForm.between(1, maxDay);
  const maxHours = parseMaxHours(s.maxHours);
  if (maxHours === null) errors.maxHours = t.jobForm.maxHoursRange;

  const schedule = parseSchedule(s);
  if (!schedule) errors.schedule = t.jobForm.intervalOrder;
  else if (!s.weekdays.length) errors.schedule = t.jobForm.pickWeekday;
  else if (!s.intervals.length) errors.schedule = t.jobForm.addInterval;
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
      maxMinutesPerDay: Math.round(maxHours! * 60),
      schedule: schedule!,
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
  const { t } = useI18n();
  const today = toDateKey(now);
  const [s, setS] = useState<FormState>(() =>
    initialState(job, today, data.jobs.map((j) => j.color)),
  );
  const [errors, setErrors] = useState<Errors>({});
  const [overlaps, setOverlaps] = useState<Overlap[] | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setS((prev) => ({ ...prev, [key]: value }));

  const currentRate = job ? rateEntryFor(job, today) : null;
  const typedRate = parseMoneyInput(s.rate);
  const rateChanged =
    job !== null && typedRate !== null && (typedRate !== currentRate?.cents || s.rateUnit !== currentRate.unit);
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
        rate: { cents, unit: s.rateUnit, since },
        replaceLaterRates: rateChanged,
      });
      toast.success(job ? t.jobForm.updated : t.jobForm.created);
      onDone();
    } catch (err) {
      toast.error(t.jobForm.saveError(String(err)));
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

  /** An hourly amount makes no sense as a salary (and vice versa): when editing, the field restarts. */
  function changeRateUnit(unit: RateUnit) {
    setS((prev) => ({
      ...prev,
      rateUnit: unit,
      rate: !currentRate ? prev.rate : unit === currentRate.unit ? centsToInput(currentRate.cents) : "",
    }));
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
        <Button variant="ghost" size="icon-sm" onClick={onDone} aria-label={t.common.back}>
          <ArrowLeft />
        </Button>
        <h2 className="text-sm font-semibold">{job ? t.jobForm.editTitle : t.jobForm.newTitle}</h2>
      </div>

      <Field label={t.jobForm.name} htmlFor="job-name" error={errors.name}>
        <Input
          id="job-name"
          autoFocus
          value={s.name}
          placeholder={t.jobForm.namePlaceholder}
          onChange={(e) => set("name", e.target.value)}
        />
      </Field>

      <Field label={t.jobForm.color}>
        <div className="flex gap-2">
          {JOB_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={t.jobForm.colorAria(c)}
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
        <Field label={t.jobForm.currency}>
          <Select value={s.currency} onValueChange={(v) => set("currency", v as Currency)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="USD">{t.jobForm.usd}</SelectItem>
              <SelectItem value="BRL">{t.jobForm.brl}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label={t.jobForm.rateUnit}>
          <Select value={s.rateUnit} onValueChange={(v) => changeRateUnit(v as RateUnit)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hour">{t.jobForm.rateUnits.hour}</SelectItem>
              <SelectItem value="month">{t.jobForm.rateUnits.month}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>

      <Field
        label={t.jobForm.rate[s.rateUnit]}
        htmlFor="job-rate"
        error={errors.rate}
        hint={s.rateUnit === "month" ? (monthlyPreview(s, job, data, today) ?? t.jobForm.monthlyHint) : undefined}
      >
        <Input
          id="job-rate"
          inputMode="decimal"
          value={s.rate}
          placeholder={centsToInput(RATE_EXAMPLE[s.rateUnit])}
          onChange={(e) => set("rate", e.target.value)}
        />
      </Field>

      {rateChanged && (
        <Field
          label={t.jobForm.rateSince}
          htmlFor="job-rate-since"
          error={errors.rateSince}
          hint={t.jobForm.rateSinceHint}
        >
          <DateInput
            id="job-rate-since"
            value={s.rateSince}
            onChange={(v) => set("rateSince", v)}
          />
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label={t.jobForm.startDate} htmlFor="job-start" error={errors.startDate} hint={t.jobForm.startHint}>
          <DateInput id="job-start" value={s.startDate} onChange={(v) => set("startDate", v)} />
        </Field>
        <Field label={t.jobForm.endDate} htmlFor="job-end" error={errors.endDate}>
          <div className="flex gap-1">
            <DateInput id="job-end" value={s.endDate} onChange={(v) => set("endDate", v)} placeholder={t.jobForm.noEndDate} />
            {s.endDate && (
              <Button variant="ghost" size="icon" onClick={() => set("endDate", "")} aria-label={t.jobForm.clearEndDate}>
                <X />
              </Button>
            )}
          </div>
        </Field>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Field label={t.jobForm.payCycle}>
          <Select
            value={s.payCycle}
            onValueChange={(v) => {
              const cycle = v as PayCycle;
              setS((prev) => ({
                ...prev,
                payCycle: cycle,
                payDay: cycle === "biweekly" && Number(prev.payDay) > 15 ? "15" : prev.payDay,
              }));
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="monthly">{t.jobForm.monthly}</SelectItem>
              <SelectItem value="biweekly">{t.jobForm.biweekly}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field
          label={t.jobForm.payDay}
          htmlFor="job-payday"
          error={errors.payDay}
          hint={s.payCycle === "biweekly" ? t.jobForm.payDayHint : undefined}
        >
          <Input
            id="job-payday"
            type="number"
            min={1}
            max={s.payCycle === "biweekly" ? 15 : 31}
            value={s.payDay}
            onChange={(e) => set("payDay", e.target.value)}
          />
        </Field>
        <Field label={t.jobForm.maxHours} htmlFor="job-max" error={errors.maxHours}>
          <Input
            id="job-max"
            inputMode="decimal"
            value={s.maxHours}
            onChange={(e) => set("maxHours", e.target.value)}
          />
        </Field>
      </div>

      <Field label={t.jobForm.schedule} error={errors.schedule}>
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
              {weekdayNames()[wd]}
            </button>
          ))}
        </div>
        <div className="mt-1 flex flex-col gap-2">
          {s.intervals.map((iv, i) => (
            <div key={i} className="flex items-center gap-2">
              <TimeInput
                aria-label={t.jobForm.start}
                value={iv.start}
                onChange={(v) => updateInterval(i, "start", v)}
              />
              <span className="text-muted-foreground">–</span>
              <TimeInput
                aria-label={t.jobForm.end}
                value={iv.end}
                onChange={(v) => updateInterval(i, "end", v)}
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={t.jobForm.removeInterval}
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
            <Plus /> {t.jobForm.interval}
          </Button>
        </div>
      </Field>

      {job && sortedRates.length > 0 && (
        <Field label={t.jobForm.rateHistory}>
          <ul className="flex flex-col divide-y divide-border rounded-lg border">
            {sortedRates.map((r) => (
              <li key={r.since} className="flex items-center justify-between px-3 py-1.5 text-sm">
                <span className="tabular">{t.common.per[r.unit](formatMoney(r.cents, job.currency))}</span>
                <span className="text-xs text-muted-foreground">{t.common.since(formatDate(r.since))}</span>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  disabled={sortedRates.length === 1}
                  aria-label={t.jobForm.deleteRate}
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
          {t.common.cancel}
        </Button>
        <Button onClick={submit} disabled={saving}>
          {t.common.save}
        </Button>
      </div>

      <AlertDialog open={overlaps !== null} onOpenChange={(open) => !open && setOverlaps(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.jobForm.overlapTitle}</AlertDialogTitle>
            <AlertDialogDescription>{overlaps ? overlapMessage(overlaps) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.back}</AlertDialogCancel>
            <Button
              onClick={() => {
                setOverlaps(null);
                void persist();
              }}
            >
              {t.jobForm.saveAnyway}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
