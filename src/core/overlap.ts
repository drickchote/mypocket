import { intersectRanges } from "./intervals";
import type { DateKey, Job, Range, ScheduleInterval } from "./types";

export interface OverlapCandidate {
  id: number | null;
  schedule: ScheduleInterval[];
  startDate: DateKey;
  endDate: DateKey | null;
}

export interface OverlapGroup {
  weekdays: number[];
  ranges: Range[];
}

export interface Overlap {
  jobId: number;
  jobName: string;
  groups: OverlapGroup[];
}

function rangesOf(schedule: ScheduleInterval[], weekday: number): Range[] {
  return schedule.filter((s) => s.weekday === weekday).map((s) => ({ start: s.start, end: s.end }));
}

function datesIntersect(a: OverlapCandidate, b: Job): boolean {
  const aEnd = a.endDate ?? "9999-12-31";
  const bEnd = b.endDate ?? "9999-12-31";
  return a.startDate <= bEnd && b.startDate <= aEnd;
}

/**
 * Hours of the candidate source that coincide with other sources (counted in the total, not archived
 * and with intersecting dates).
 * Dias da semana com a mesma interseção são agrupados (ex.: seg–sex, 9h–12h).
 */
export function findOverlaps(candidate: OverlapCandidate, jobs: Job[]): Overlap[] {
  const out: Overlap[] = [];
  for (const other of jobs) {
    if (other.id === candidate.id || other.archivedAt || !other.active) continue;
    if (!datesIntersect(candidate, other)) continue;
    const groups: OverlapGroup[] = [];
    // Segunda primeiro, domingo por último.
    for (const wd of [1, 2, 3, 4, 5, 6, 0]) {
      const common = intersectRanges(rangesOf(candidate.schedule, wd), rangesOf(other.schedule, wd));
      if (!common.length) continue;
      const sig = JSON.stringify(common);
      const group = groups.find((g) => JSON.stringify(g.ranges) === sig);
      if (group) group.weekdays.push(wd);
      else groups.push({ weekdays: [wd], ranges: common });
    }
    if (groups.length) out.push({ jobId: other.id, jobName: other.name, groups });
  }
  return out;
}
