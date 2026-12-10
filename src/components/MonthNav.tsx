import { addMonths } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseMonthKey, toMonthKey } from "@/core/time";
import type { MonthKey } from "@/core/types";
import { useI18n } from "@/i18n/useI18n";
import { formatMonthTitle } from "@/lib/format";

export function MonthNav({ month, onChange }: { month: MonthKey; onChange: (m: MonthKey) => void }) {
  const { t } = useI18n();
  const date = parseMonthKey(month);
  const label = formatMonthTitle(date);
  return (
    <div className="flex items-center justify-between">
      <Button variant="ghost" size="icon-sm" aria-label={t.calendar.previousMonth} onClick={() => onChange(toMonthKey(addMonths(date, -1)))}>
        <ChevronLeft />
      </Button>
      <span className="text-sm font-medium">{label}</span>
      <Button variant="ghost" size="icon-sm" aria-label={t.calendar.nextMonth} onClick={() => onChange(toMonthKey(addMonths(date, 1)))}>
        <ChevronRight />
      </Button>
    </div>
  );
}
