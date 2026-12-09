import type { Currency, Period } from "@/core/types";
import { getDb, notifyChanged } from "./database";

export type FrequencyMode = "tempo_real" | "minutos" | "horas" | "dias";
export type WidgetPosition = "lembrar" | "sup_dir" | "sup_esq" | "inf_dir" | "inf_esq";

export interface Settings {
  displayCurrency: Currency;
  widgetPeriod: Period;
  frequencyMode: FrequencyMode;
  frequencyValue: number;
  quoteIntervalMin: number;
  autostart: boolean;
  widgetPosition: WidgetPosition;
}

export const DEFAULT_SETTINGS: Settings = {
  displayCurrency: "USD",
  widgetPeriod: "dia",
  frequencyMode: "tempo_real",
  frequencyValue: 15,
  quoteIntervalMin: 60,
  autostart: false,
  widgetPosition: "lembrar",
};

interface SettingsRow {
  moeda_exibicao: string;
  periodo_widget: string;
  frequencia_modo: string;
  frequencia_valor: number;
  intervalo_cotacao_min: number;
  iniciar_com_sistema: number;
  posicao_widget: string;
}

export async function loadSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.select<SettingsRow[]>("SELECT * FROM settings WHERE id = 1");
  const r = rows[0];
  if (!r) return DEFAULT_SETTINGS;
  return {
    displayCurrency: r.moeda_exibicao === "BRL" ? "BRL" : "USD",
    widgetPeriod: (["dia", "semana", "mes", "ano"].includes(r.periodo_widget)
      ? r.periodo_widget
      : "dia") as Period,
    frequencyMode: (["tempo_real", "minutos", "horas", "dias"].includes(r.frequencia_modo)
      ? r.frequencia_modo
      : "tempo_real") as FrequencyMode,
    frequencyValue: Math.max(1, Number(r.frequencia_valor) || 1),
    quoteIntervalMin: Math.max(5, Number(r.intervalo_cotacao_min) || 60),
    autostart: Boolean(r.iniciar_com_sistema),
    widgetPosition: (r.posicao_widget || "lembrar") as WidgetPosition,
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const s = { ...(await loadSettings()), ...patch };
  const db = await getDb();
  await db.execute(
    `UPDATE settings SET moeda_exibicao = $1, periodo_widget = $2, frequencia_modo = $3,
       frequencia_valor = $4, intervalo_cotacao_min = $5, iniciar_com_sistema = $6, posicao_widget = $7
     WHERE id = 1`,
    [
      s.displayCurrency,
      s.widgetPeriod,
      s.frequencyMode,
      Math.max(1, Math.round(s.frequencyValue)),
      Math.max(5, Math.round(s.quoteIntervalMin)),
      s.autostart ? 1 : 0,
      s.widgetPosition,
    ],
  );
  await notifyChanged();
}

/** Intervalo do relógio do widget em ms (0 = tempo real, a cada segundo). */
export function frequencyMs(s: Pick<Settings, "frequencyMode" | "frequencyValue">): number {
  const v = Math.max(1, s.frequencyValue);
  switch (s.frequencyMode) {
    case "tempo_real":
      return 1000;
    case "minutos":
      return v * 60_000;
    case "horas":
      return v * 3_600_000;
    case "dias":
      return v * 86_400_000;
  }
}
