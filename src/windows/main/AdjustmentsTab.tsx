import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DateInput, TimeInput } from "@/components/DateTimeInputs";
import { Field } from "@/components/Field";
import { MonthNav } from "@/components/MonthNav";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatClock, isValidDateKey, monthOf, parseClock, toDateKey, toMonthKey } from "@/core/time";
import type { Adjustment, AdjustmentKind, CoreData, Job } from "@/core/types";
import { deleteAdjustment, saveAdjustment } from "@/db/repo";
import { formatDate, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

const KIND_LABEL: Record<AdjustmentKind, string> = {
  extra: "Horas extras",
  preencher_dia: "Preencher dia",
  remover: "Remover horas",
};

function detail(a: Adjustment): string {
  if (a.kind === "preencher_dia") return "conta como dia cheio";
  if (a.start !== null && a.end !== null) return `${formatClock(a.start)}–${formatClock(a.end)}`;
  return formatDuration(a.minutes ?? 0);
}

export function AdjustmentsTab({ data, now }: { data: CoreData; now: Date }) {
  const [month, setMonth] = useState(() => toMonthKey(now));
  const [editing, setEditing] = useState<Adjustment | "new" | null>(null);
  const jobs = data.jobs.filter((j) => !j.archivedAt);
  const jobById = new Map(data.jobs.map((j) => [j.id, j]));
  const items = data.adjustments
    .filter((a) => monthOf(a.date) === month && jobById.has(a.jobId))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start ?? 0) - (b.start ?? 0)));

  return (
    <div className="flex flex-col gap-3 pb-4">
      <p className="text-xs text-muted-foreground">
        Exceções ao horário: horas extras, dias trabalhados fora do calendário ou dias pela metade. O máximo de
        horas por dia continua valendo.
      </p>
      <MonthNav month={month} onChange={setMonth} />
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nenhum ajuste neste mês.</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border bg-card">
          {items.map((a) => {
            const job = jobById.get(a.jobId)!;
            return (
              <li key={a.id} className="flex items-center gap-3 px-3 py-2">
                <span className="size-2 shrink-0 rounded-full" style={{ background: job.color }} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-medium">{formatDate(a.date, "EEE, dd/MM")}</span> ·{" "}
                    <span className={cn(a.kind === "remover" ? "text-destructive" : "text-primary")}>
                      {KIND_LABEL[a.kind]}
                    </span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {job.name} · {detail(a)}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label="Editar ajuste" onClick={() => setEditing(a)}>
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Excluir ajuste"
                  onClick={() => void deleteAdjustment(a.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <Button variant="outline" disabled={jobs.length === 0} onClick={() => setEditing("new")}>
        <Plus /> Novo ajuste
      </Button>
      {jobs.length === 0 && (
        <p className="text-center text-xs text-muted-foreground">Cadastre uma fonte de receita primeiro.</p>
      )}

      {editing !== null && (
        <AdjustmentDialog
          key={editing === "new" ? "new" : editing.id}
          adjustment={editing === "new" ? null : editing}
          jobs={jobs}
          defaultDate={month === toMonthKey(now) ? toDateKey(now) : `${month}-01`}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

type Mode = "intervalo" | "duracao";

function AdjustmentDialog({
  adjustment,
  jobs,
  defaultDate,
  onClose,
}: {
  adjustment: Adjustment | null;
  jobs: Job[];
  defaultDate: string;
  onClose: () => void;
}) {
  const a = adjustment;
  const [jobId, setJobId] = useState(String(a?.jobId ?? jobs[0]?.id ?? ""));
  const [kind, setKind] = useState<AdjustmentKind>(a?.kind ?? "extra");
  const [date, setDate] = useState(a?.date ?? defaultDate);
  const [mode, setMode] = useState<Mode>(a && a.start === null && a.kind !== "preencher_dia" ? "duracao" : "intervalo");
  const [start, setStart] = useState(a?.start != null ? formatClock(a.start) : "18:00");
  const [end, setEnd] = useState(a?.end != null ? formatClock(a.end) : "20:00");
  const [duration, setDuration] = useState(a?.minutes != null ? formatClock(a.minutes) : "01:00");
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!isValidDateKey(date)) return setError("Data inválida.");
    let s: number | null = null;
    let e: number | null = null;
    let minutes: number | null = null;
    if (kind !== "preencher_dia") {
      if (mode === "intervalo") {
        s = parseClock(start);
        e = parseClock(end);
        if (s === null || e === null || e <= s) return setError("O início precisa ser antes do fim (no mesmo dia).");
      } else {
        minutes = parseClock(duration);
        if (!minutes) return setError("Informe a duração em horas e minutos (ex.: 01:30).");
      }
    }
    try {
      await saveAdjustment({ id: a?.id ?? null, jobId: Number(jobId), date, kind, start: s, end: e, minutes });
      onClose();
    } catch (err) {
      toast.error(String(err));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{a ? "Editar ajuste" : "Novo ajuste"}</DialogTitle>
          <DialogDescription>O máximo de horas por dia continua valendo.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fonte">
              <Select value={jobId} onValueChange={setJobId}>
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
            </Field>
            <Field label="Data" htmlFor="adj-date">
              <DateInput id="adj-date" value={date} onChange={setDate} />
            </Field>
          </div>
          <Field label="Tipo">
            <Select value={kind} onValueChange={(v) => setKind(v as AdjustmentKind)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="extra">Horas extras</SelectItem>
                <SelectItem value="preencher_dia">Preencher dia (conta como dia cheio)</SelectItem>
                <SelectItem value="remover">Remover horas</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {kind !== "preencher_dia" && (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                {(["intervalo", "duracao"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={cn(
                      "rounded-md py-1 text-xs font-medium",
                      mode === m ? "bg-background text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {m === "intervalo" ? "Início e fim" : "Duração"}
                  </button>
                ))}
              </div>
              {mode === "intervalo" ? (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Início" htmlFor="adj-start">
                    <TimeInput id="adj-start" value={start} onChange={setStart} />
                  </Field>
                  <Field label="Fim" htmlFor="adj-end">
                    <TimeInput id="adj-end" value={end} onChange={setEnd} />
                  </Field>
                </div>
              ) : (
                <Field label="Duração (h:mm)" htmlFor="adj-dur">
                  <TimeInput id="adj-dur" value={duration} onChange={setDuration} placeholder="01:30" />
                </Field>
              )}
            </>
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => void save()}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
