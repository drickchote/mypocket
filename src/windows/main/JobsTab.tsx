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
import { useI18n } from "@/i18n/useI18n";
import { formatDate } from "@/lib/format";
import { maxHoursText, payText, rateText, scheduleSummary } from "@/lib/jobText";
import { cn } from "@/lib/utils";
import { JobForm } from "./JobForm";

export function JobsTab({ data, now }: { data: CoreData; now: Date }) {
  const { t } = useI18n();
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
          <p className="font-medium">{t.jobs.emptyTitle}</p>
          <p className="text-sm text-muted-foreground">{t.jobs.emptyText}</p>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus /> {t.jobs.add}
        </Button>
        <Button
          variant="link"
          size="sm"
          onClick={async () => {
            try {
              await createExampleJobs(now, t.jobs.exampleNames);
              toast.success(t.jobs.examplesCreated(...t.jobs.exampleNames));
            } catch (err) {
              toast.error(String(err));
            }
          }}
        >
          {t.jobs.createExamples}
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
          data={data}
          now={now}
          onEdit={() => setEditing(job.id)}
          onDelete={() => setToDelete(job)}
        />
      ))}
      <Button variant="outline" onClick={() => setEditing("new")}>
        <Plus /> {t.jobs.add}
      </Button>

      {archived.length > 0 && (
        <>
          <p className="mt-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.jobs.archived}</p>
          {archived.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              data={data}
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
            <AlertDialogTitle>{t.jobs.deleteTitle(toDelete?.name ?? "")}</AlertDialogTitle>
            <AlertDialogDescription>{t.jobs.deleteText}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.back}</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={async () => {
                if (toDelete) await deleteJob(toDelete.id);
                setToDelete(null);
              }}
            >
              {t.common.delete}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function JobCard({
  job,
  data,
  now,
  onEdit,
  onDelete,
}: {
  job: Job;
  data: CoreData;
  now: Date;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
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
          aria-label={t.jobs.countInTotal(job.name)}
          title={job.active ? t.jobs.countingTitle : t.jobs.notCountingTitle}
        />
      )}
      <div className={cn("min-w-0 flex-1", !job.archivedAt && !job.active && "opacity-60")}>
        <div className="flex items-center gap-2">
          {!job.archivedAt && (
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: job.color }} />
          )}
          <p className="truncate font-medium">{job.name}</p>
          <Badge variant="secondary">{job.currency}</Badge>
          {ended && <Badge variant="outline">{t.jobs.ended}</Badge>}
          {!job.archivedAt && !job.active && <Badge variant="outline">{t.jobs.outOfTotal}</Badge>}
        </div>
        <p className="text-sm text-money tabular">{rateText(job, today, data)}</p>
        <p className="text-xs text-muted-foreground">
          {scheduleSummary(job)} · {maxHoursText(job)}
        </p>
        <p className="text-xs text-muted-foreground">
          {payText(job)} · {t.common.since(formatDate(job.startDate))}
          {job.endDate ? t.jobs.until(formatDate(job.endDate)) : ""}
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={t.jobs.actions(job.name)}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil /> {t.common.edit}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void setJobArchived(job.id, !job.archivedAt)}>
            {job.archivedAt ? (
              <>
                <ArchiveRestore /> {t.jobs.unarchive}
              </>
            ) : (
              <>
                <Archive /> {t.jobs.archive}
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2 /> {t.common.delete}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
