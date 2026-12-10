import { rateFor, scheduleRangesFor, scheduleWeekdays } from "@/core/day";
import type { DateKey, Job } from "@/core/types";
import { messages } from "@/i18n/language";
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
  if (!groups.length) return messages().jobs.noSchedule;
  return groups.map((g) => `${formatWeekdays(g.days)}, ${g.text}`).join(" · ");
}

export function rateText(job: Job, today: DateKey): string {
  return `${formatMoney(rateFor(job, today), job.currency)}/h`;
}

export function maxHoursText(job: Job): string {
  return messages().jobs.maxHours(formatDuration(job.maxMinutesPerDay));
}

export function payText(job: Job): string {
  const t = messages().jobs;
  if (job.payCycle === "monthly") return t.payMonthly(job.payDay);
  const second = job.payDay >= 15 ? t.lastDay : t.payDayN(job.payDay + 15);
  return t.payBiweekly(Math.min(job.payDay, 15), second);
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
