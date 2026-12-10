import { useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import type { Currency, Period } from "@/core/types";
import { saveSettings, type FrequencyMode, type Settings, type WidgetPosition } from "@/db/settings";
import { PERIOD_LABEL } from "@/lib/format";

function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <Label className="text-sm">{label}</Label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** Number saved when leaving the field (avoids writing on every keystroke). */
function NumberSetting({
  value,
  min,
  onCommit,
  ariaLabel,
}: {
  value: number;
  min: number;
  onCommit: (n: number) => void;
  ariaLabel: string;
}) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(String(value));
  }
  const commit = () => {
    const n = Math.round(Number(text));
    if (Number.isFinite(n) && n >= min) onCommit(n);
    else setText(String(value));
  };
  return (
    <Input
      aria-label={ariaLabel}
      className="w-20"
      type="number"
      min={min}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
    />
  );
}

export interface PreferencesExtras {
  /** Exchange rate section. */
  quoteSection?: ReactNode;
  /** Turns launch at login on/off. */
  onAutostartChange?: (enabled: boolean) => Promise<void>;
}

export function PreferencesTab({ settings, extras }: { settings: Settings; extras?: PreferencesExtras }) {
  const save = (patch: Partial<Settings>) => void saveSettings(patch);

  return (
    <div className="flex flex-col pb-4">
      <Row label="Moeda de exibição" hint="Valores em outra moeda são convertidos pela cotação.">
        <Select value={settings.displayCurrency} onValueChange={(v) => save({ displayCurrency: v as Currency })}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="USD">USD</SelectItem>
            <SelectItem value="BRL">BRL</SelectItem>
          </SelectContent>
        </Select>
      </Row>
      <Separator />
      <Row label="Período padrão do widget">
        <Select value={settings.widgetPeriod} onValueChange={(v) => save({ widgetPeriod: v as Period })}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
              <SelectItem key={p} value={p}>
                {PERIOD_LABEL[p]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
      <Separator />
      <Row
        label="Atualização do widget"
        hint={
          settings.frequencyMode === "realtime"
            ? "O valor é redesenhado a cada segundo."
            : "O valor salta para o exato, com a animação de subida."
        }
      >
        <div className="flex items-center gap-2">
          {settings.frequencyMode !== "realtime" && (
            <NumberSetting
              ariaLabel="A cada"
              value={settings.frequencyValue}
              min={1}
              onCommit={(n) => save({ frequencyValue: n })}
            />
          )}
          <Select
            value={settings.frequencyMode}
            onValueChange={(v) => save({ frequencyMode: v as FrequencyMode })}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="realtime">Tempo real</SelectItem>
              <SelectItem value="minutes">Minutos</SelectItem>
              <SelectItem value="hours">Horas</SelectItem>
              <SelectItem value="days">Dias</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Row>
      <Separator />
      <Row label="Intervalo da cotação" hint="Em minutos (padrão: 60).">
        <NumberSetting
          ariaLabel="Intervalo da cotação em minutos"
          value={settings.quoteIntervalMin}
          min={5}
          onCommit={(n) => save({ quoteIntervalMin: n })}
        />
      </Row>
      {extras?.quoteSection}
      <Separator />
      <Row label="Iniciar com o sistema">
        <Switch
          checked={settings.autostart}
          onCheckedChange={async (checked) => {
            try {
              if (extras?.onAutostartChange) await extras.onAutostartChange(checked);
              save({ autostart: checked });
            } catch {
              // The error was already shown; the switch goes back to the saved state.
            }
          }}
        />
      </Row>
      <Separator />
      <Row label="Posição do widget" hint="Arraste o widget para movê-lo; a posição é lembrada.">
        <Select value={settings.widgetPosition} onValueChange={(v) => save({ widgetPosition: v as WidgetPosition })}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="remember">Lembrar a última</SelectItem>
            <SelectItem value="top_right">Canto superior direito</SelectItem>
            <SelectItem value="top_left">Canto superior esquerdo</SelectItem>
            <SelectItem value="bottom_right">Canto inferior direito</SelectItem>
            <SelectItem value="bottom_left">Canto inferior esquerdo</SelectItem>
          </SelectContent>
        </Select>
      </Row>
    </div>
  );
}
