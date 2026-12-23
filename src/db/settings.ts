import type { Currency, Period } from "@/core/types";
import type { Language } from "@/i18n/language";
import { fromDb, getDb, notifyChanged, type DbValues } from "./database";

export type FrequencyMode = "realtime" | "minutes" | "hours" | "days";
export type WidgetPosition = "remember" | "top_right" | "top_left" | "bottom_right" | "bottom_left";

const PERIOD_DB: DbValues<Period> = { day: "dia", week: "semana", month: "mes", year: "ano", total: "total" };
const FREQUENCY_DB: DbValues<FrequencyMode> = {
  realtime: "tempo_real",
  minutes: "minutos",
  hours: "horas",
  days: "dias",
};
const POSITION_DB: DbValues<WidgetPosition> = {
  remember: "lembrar",
  top_right: "sup_dir",
  top_left: "sup_esq",
  bottom_right: "inf_dir",
  bottom_left: "inf_esq",
};

export interface Settings {
  displayCurrency: Currency;
  widgetPeriod: Period;
  frequencyMode: FrequencyMode;
  frequencyValue: number;
  quoteIntervalMin: number;
  autostart: boolean;
  widgetPosition: WidgetPosition;
  /** Interface language; null = follow the system language. */
  language: Language | null;
}

export const DEFAULT_SETTINGS: Settings = {
  displayCurrency: "USD",
  widgetPeriod: "day",
  frequencyMode: "realtime",
  frequencyValue: 15,
  quoteIntervalMin: 60,
  autostart: false,
  widgetPosition: "remember",
  language: null,
};

interface SettingsRow {
  moeda_exibicao: string;
  periodo_widget: string;
  frequencia_modo: string;
  frequencia_valor: number;
  intervalo_cotacao_min: number;
  iniciar_com_sistema: number;
  posicao_widget: string;
  idioma: string | null;
}

export async function loadSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.select<SettingsRow[]>("SELECT * FROM settings WHERE id = 1");
  const r = rows[0];
  if (!r) return DEFAULT_SETTINGS;
  return {
    displayCurrency: r.moeda_exibicao === "BRL" ? "BRL" : "USD",
    widgetPeriod: fromDb(PERIOD_DB, r.periodo_widget, "day"),
    frequencyMode: fromDb(FREQUENCY_DB, r.frequencia_modo, "realtime"),
    frequencyValue: Math.max(1, Number(r.frequencia_valor) || 1),
    quoteIntervalMin: Math.max(5, Number(r.intervalo_cotacao_min) || 60),
    autostart: Boolean(r.iniciar_com_sistema),
    widgetPosition: fromDb(POSITION_DB, r.posicao_widget, "remember"),
    language: r.idioma === "pt-BR" || r.idioma === "en" ? r.idioma : null,
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const s = { ...(await loadSettings()), ...patch };
  const db = await getDb();
  await db.execute(
    `UPDATE settings SET moeda_exibicao = $1, periodo_widget = $2, frequencia_modo = $3,
       frequencia_valor = $4, intervalo_cotacao_min = $5, iniciar_com_sistema = $6, posicao_widget = $7,
       idioma = $8
     WHERE id = 1`,
    [
      s.displayCurrency,
      PERIOD_DB[s.widgetPeriod],
      FREQUENCY_DB[s.frequencyMode],
      Math.max(1, Math.round(s.frequencyValue)),
      Math.max(5, Math.round(s.quoteIntervalMin)),
      s.autostart ? 1 : 0,
      POSITION_DB[s.widgetPosition],
      s.language,
    ],
  );
  await notifyChanged();
}

/** Widget clock interval in ms (real time = every second). */
export function frequencyMs(s: Pick<Settings, "frequencyMode" | "frequencyValue">): number {
  const v = Math.max(1, s.frequencyValue);
  switch (s.frequencyMode) {
    case "realtime":
      return 1000;
    case "minutes":
      return v * 60_000;
    case "hours":
      return v * 3_600_000;
    case "days":
      return v * 86_400_000;
  }
}
