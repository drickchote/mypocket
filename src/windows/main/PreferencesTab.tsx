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

/** Número salvo ao sair do campo (evita gravar a cada tecla). */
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
  /** Seção da cotação (etapa de cotação). */
  quoteSection?: ReactNode;
  /** Liga/desliga o início com o sistema. */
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
          settings.frequencyMode === "tempo_real"
            ? "O valor é redesenhado a cada segundo."
            : "O valor salta para o exato, com a animação de subida."
        }
      >
        <div className="flex items-center gap-2">
          {settings.frequencyMode !== "tempo_real" && (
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
              <SelectItem value="tempo_real">Tempo real</SelectItem>
              <SelectItem value="minutos">Minutos</SelectItem>
              <SelectItem value="horas">Horas</SelectItem>
              <SelectItem value="dias">Dias</SelectItem>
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
              // O erro já foi mostrado; a chave volta ao estado salvo.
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
            <SelectItem value="lembrar">Lembrar a última</SelectItem>
            <SelectItem value="sup_dir">Canto superior direito</SelectItem>
            <SelectItem value="sup_esq">Canto superior esquerdo</SelectItem>
            <SelectItem value="inf_dir">Canto inferior direito</SelectItem>
            <SelectItem value="inf_esq">Canto inferior esquerdo</SelectItem>
          </SelectContent>
        </Select>
      </Row>
    </div>
  );
}
