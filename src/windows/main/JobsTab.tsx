import { useState } from "react";
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toDateKey } from "@/core/time";
import type { CoreData, Job } from "@/core/types";
import { createExampleJobs, deleteJob, setJobActive, setJobArchived } from "@/db/repo";
import { formatDate } from "@/lib/format";
import { maxHoursText, payText, rateText, scheduleSummary } from "@/lib/jobText";
import { cn } from "@/lib/utils";
import { JobForm } from "./JobForm";

export function JobsTab({ data, now }: { data: CoreData; now: Date }) {
  // null = list; "new" = creating; number = editing the source with that id.
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [toDelete, setToDelete] = useState<Job | null>(null);

  if (editing !== null) {
    const job = editing === "new" ? null : (data.jobs.find((j) => j.id === editing) ?? null);
    return <JobForm key={String(editing)} job={job} data={data} now={now} onDone={() => setEditing(null)} />;
  }

  const active = data.jobs.filter((j) => !j.archivedAt);
  const archived = data.jobs.filter((j) => j.archivedAt);

  if (data.jobs.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <Wallet className="size-6" />
        </div>
        <div>
          <p className="font-medium">Nenhuma fonte de receita ainda</p>
          <p className="text-sm text-muted-foreground">
            Cadastre um trabalho, freela ou qualquer receita por hora.
          </p>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus /> Adicionar fonte de receita
        </Button>
        <Button
          variant="link"
          size="sm"
          onClick={async () => {
            try {
              await createExampleJobs(now);
              toast.success("Exemplos criados: Trabalho 1 e Trabalho 2.");
            } catch (err) {
              toast.error(String(err));
            }
          }}
        >
          Criar exemplos
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 pb-4">
      {active.map((job) => (
        <JobCard
          key={job.id}
          job={job}
          now={now}
          onEdit={() => setEditing(job.id)}
          onDelete={() => setToDelete(job)}
        />
      ))}
      <Button variant="outline" onClick={() => setEditing("new")}>
        <Plus /> Adicionar fonte de receita
      </Button>

      {archived.length > 0 && (
        <>
          <p className="mt-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Arquivadas</p>
          {archived.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              now={now}
              onEdit={() => setEditing(job.id)}
              onDelete={() => setToDelete(job)}
            />
          ))}
        </>
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {toDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              O histórico, as taxas, os ajustes e os calendários desta fonte serão apagados. Para só
              parar de contar e manter o histórico, use "Arquivar" ou defina uma data de fim.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={async () => {
                if (toDelete) await deleteJob(toDelete.id);
                setToDelete(null);
              }}
            >
              Excluir
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function JobCard({
  job,
  now,
  onEdit,
  onDelete,
}: {
  job: Job;
  now: Date;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const today = toDateKey(now);
  const ended = job.endDate !== null && job.endDate < today;
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border bg-card p-3",
        job.archivedAt && "opacity-60",
      )}
    >
      {job.archivedAt ? (
        <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: job.color }} />
      ) : (
        <Checkbox
          className="mt-1"
          checked={job.active}
          onCheckedChange={(checked) => void setJobActive(job.id, checked === true)}
          aria-label={`Somar ${job.name} no total`}
          title={job.active ? "Somando no total (desmarque para só planejar)" : "Fora do total (marque para somar)"}
        />
      )}
      <div className={cn("min-w-0 flex-1", !job.archivedAt && !job.active && "opacity-60")}>
        <div className="flex items-center gap-2">
          {!job.archivedAt && (
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: job.color }} />
          )}
          <p className="truncate font-medium">{job.name}</p>
          <Badge variant="secondary">{job.currency}</Badge>
          {ended && <Badge variant="outline">Encerrada</Badge>}
          {!job.archivedAt && !job.active && <Badge variant="outline">Fora do total</Badge>}
        </div>
        <p className="text-sm text-money tabular">{rateText(job, today)}</p>
        <p className="text-xs text-muted-foreground">
          {scheduleSummary(job)} · {maxHoursText(job)}
        </p>
        <p className="text-xs text-muted-foreground">
          {payText(job)} · desde {formatDate(job.startDate)}
          {job.endDate ? ` até ${formatDate(job.endDate)}` : ""}
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${job.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil /> Editar
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void setJobArchived(job.id, !job.archivedAt)}>
            {job.archivedAt ? (
              <>
                <ArchiveRestore /> Desarquivar
              </>
            ) : (
              <>
                <Archive /> Arquivar
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2 /> Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
