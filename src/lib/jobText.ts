import { indexData, rateEntryFor, rateFor, scheduleRangesFor, scheduleWeekdays } from "@/core/day";
import type { CoreData, DateKey, Job } from "@/core/types";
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

/** "R$ 25,00/h" or, with a monthly salary, "R$ 5.000,00/mês · R$ 28,41/h". */
export function rateText(job: Job, today: DateKey, data: CoreData): string {
  const { per } = messages().common;
  const hour = per.hour(formatMoney(rateFor(job, today, indexData(data)), job.currency));
  const entry = rateEntryFor(job, today);
  if (entry?.unit !== "month") return hour;
  return `${per.month(formatMoney(entry.cents, job.currency))} · ${hour}`;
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
