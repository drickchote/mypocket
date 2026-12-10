import { rateFor, scheduleRangesFor, scheduleWeekdays } from "@/core/day";
import type { DateKey, Job } from "@/core/types";
import { formatDuration, formatMoney, formatRanges, formatWeekdays } from "./format";

/** "seg–sex, 9h–18h" (groups days with the same intervals). */
export function scheduleSummary(job: Pick<Job, "schedule">): string {
  const j = job as Job;
  const groups: { days: number[]; text: string }[] = [];
  for (const wd of scheduleWeekdays(j)) {
    const text = formatRanges(scheduleRangesFor(j, wd));
    const g = groups.find((x) => x.text === text);
    if (g) g.days.push(wd);
    else groups.push({ days: [wd], text });
  }
  if (!groups.length) return "sem horário";
  return groups.map((g) => `${formatWeekdays(g.days)}, ${g.text}`).join(" · ");
}

export function rateText(job: Job, today: DateKey): string {
  return `${formatMoney(rateFor(job, today), job.currency)}/h`;
}

export function maxHoursText(job: Job): string {
  return `máx. ${formatDuration(job.maxMinutesPerDay)}`;
}

export function payText(job: Job): string {
  if (job.payCycle === "monthly") return `Mensal, dia ${job.payDay}`;
  const second = job.payDay >= 15 ? "último dia" : `dia ${job.payDay + 15}`;
  return `Quinzenal, dia ${Math.min(job.payDay, 15)} e ${second}`;
}

export const JOB_COLORS = [
  "#22c55e",
  "#38bdf8",
  "#a78bfa",
  "#f472b6",
  "#fb923c",
  "#facc15",
  "#2dd4bf",
  "#f87171",
];
