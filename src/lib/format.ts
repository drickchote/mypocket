import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { parseDateKey } from "@/core/time";
import type { Overlap } from "@/core/overlap";
import type { Currency, DateKey, Period, Range } from "@/core/types";

const moneyFormatters = new Map<string, Intl.NumberFormat>();

function moneyFormatter(currency: Currency, digits: number): Intl.NumberFormat {
  const key = `${currency}:${digits}`;
  let f = moneyFormatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    moneyFormatters.set(key, f);
  }
  return f;
}

/** Centavos → "US$ 1.234,56". O arredondamento acontece só aqui. */
export function formatMoney(cents: number, currency: Currency, digits = 2): string {
  return moneyFormatter(currency, digits).format(cents / 100);
}

/** Valor em unidades da moeda (para o NumberFlow), arredondado ao centavo. */
export function centsToUnits(cents: number): number {
  return Math.round(cents) / 100;
}

/** 341 → "5 h 41 min"; 480 → "8 h"; 0 → "0 min". */
export function formatDuration(minutes: number): string {
  const total = Math.floor(minutes + 1e-9);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/** 540 → "9h"; 570 → "9h30". */
export function formatHourShort(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

export const WEEKDAY_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const WEEKDAY_LETTER = ["D", "S", "T", "Q", "Q", "S", "S"];
/** Ordem de exibição: segunda a domingo. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** [1,2,3,4,5] → "seg–sex"; [1,3] → "seg, qua"; [1,2,3,5] → "seg–qua, sex". */
export function formatWeekdays(weekdays: number[]): string {
  const pos = [...new Set(weekdays)].map((wd) => WEEK_ORDER.indexOf(wd)).sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < pos.length) {
    let j = i;
    while (j + 1 < pos.length && pos[j + 1] === pos[j] + 1) j++;
    const a = WEEKDAY_SHORT[WEEK_ORDER[pos[i]]];
    const b = WEEKDAY_SHORT[WEEK_ORDER[pos[j]]];
    if (j === i) parts.push(a);
    else if (j === i + 1) parts.push(a, b);
    else parts.push(`${a}–${b}`);
    i = j + 1;
  }
  return parts.join(", ");
}

export function formatRanges(ranges: Range[]): string {
  return joinPt(ranges.map((r) => `${formatHourShort(r.start)}–${formatHourShort(r.end)}`));
}

function joinPt(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

/** Texto do aviso de sobreposição mostrado ao salvar uma fonte. */
export function overlapMessage(overlaps: Overlap[]): string {
  return overlaps
    .map((o) => {
      const where = joinPt(
        o.groups.map((g) => `${formatWeekdays(g.weekdays)}, ${formatRanges(g.ranges)}`),
      );
      return `Este horário coincide com ${o.jobName} em ${where}. Os dois serão contados ao mesmo tempo.`;
    })
    .join(" ");
}

/** "2026-12-09" → "09/12/2026". */
export function formatDate(key: DateKey, pattern = "dd/MM/yyyy"): string {
  return format(parseDateKey(key), pattern, { locale: ptBR });
}

export function formatDateTime(iso: string): string {
  return format(new Date(iso), "dd/MM 'às' HH:mm", { locale: ptBR });
}

export const PERIOD_LABEL: Record<Period, string> = {
  dia: "Hoje",
  semana: "Semana",
  mes: "Mês",
  ano: "Ano",
};

/** Complemento de "contados …" no widget. */
export const PERIOD_SUFFIX: Record<Period, string> = {
  dia: "hoje",
  semana: "na semana",
  mes: "no mês",
  ano: "no ano",
};

/** "25,50" ou "25.50" → 2550 centavos. Devolve null se inválido. */
export function parseMoneyInput(text: string): number | null {
  const clean = text.trim().replace(/\s/g, "").replace(/^(R\$|US\$)/, "");
  if (!clean) return null;
  // Aceita "1.234,56", "1234,56" e "1234.56".
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

/** 2550 → "25,50" (para preencher inputs). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}
