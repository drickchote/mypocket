import { addMonths, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseMonthKey, toMonthKey } from "@/core/time";
import type { MonthKey } from "@/core/types";

export function MonthNav({ month, onChange }: { month: MonthKey; onChange: (m: MonthKey) => void }) {
  const date = parseMonthKey(month);
  const raw = format(date, "MMMM 'de' yyyy", { locale: ptBR });
  const label = raw.charAt(0).toUpperCase() + raw.slice(1);
  return (
    <div className="flex items-center justify-between">
      <Button variant="ghost" size="icon-sm" aria-label="Mês anterior" onClick={() => onChange(toMonthKey(addMonths(date, -1)))}>
        <ChevronLeft />
      </Button>
      <span className="text-sm font-medium">{label}</span>
      <Button variant="ghost" size="icon-sm" aria-label="Próximo mês" onClick={() => onChange(toMonthKey(addMonths(date, 1)))}>
        <ChevronRight />
      </Button>
    </div>
  );
}
