import { useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import type { Currency, Period } from "@/core/types";
import { saveSettings, type FrequencyMode, type Settings, type WidgetPosition } from "@/db/settings";
import { LANGUAGES, type Language } from "@/i18n/language";
import { useI18n } from "@/i18n/useI18n";

const PERIODS: Period[] = ["day", "week", "month", "year", "total"];
const FREQUENCIES: FrequencyMode[] = ["realtime", "minutes", "hours", "days"];
const POSITIONS: WidgetPosition[] = ["remember", "top_right", "top_left", "bottom_right", "bottom_left"];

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
  const { lang, t } = useI18n();
  const p = t.preferences;
  const save = (patch: Partial<Settings>) => void saveSettings(patch);

  return (
    <div className="flex flex-col pb-4">
      <Row label={p.language} hint={p.languageHint}>
        <Select value={lang} onValueChange={(v) => save({ language: v as Language })}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LANGUAGES.map((l) => (
              <SelectItem key={l.value} value={l.value}>
                {l.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
      <Separator />
      <Row label={p.displayCurrency} hint={p.displayCurrencyHint}>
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
      <Row label={p.widgetPeriod}>
        <Select value={settings.widgetPeriod} onValueChange={(v) => save({ widgetPeriod: v as Period })}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((period) => (
              <SelectItem key={period} value={period}>
                {t.periods.label[period]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
      <Separator />
      <Row
        label={p.widgetUpdate}
        hint={settings.frequencyMode === "realtime" ? p.realtimeHint : p.stepHint}
      >
        <div className="flex items-center gap-2">
          {settings.frequencyMode !== "realtime" && (
            <NumberSetting
              ariaLabel={p.every}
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
              {FREQUENCIES.map((f) => (
                <SelectItem key={f} value={f}>
                  {p.frequency[f]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Row>
      <Separator />
      <Row label={p.quoteInterval} hint={p.quoteIntervalHint}>
        <NumberSetting
          ariaLabel={p.quoteIntervalAria}
          value={settings.quoteIntervalMin}
          min={5}
          onCommit={(n) => save({ quoteIntervalMin: n })}
        />
      </Row>
      {extras?.quoteSection}
      <Separator />
      <Row label={p.autostart}>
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
      <Row label={p.widgetPosition} hint={p.widgetPositionHint}>
        <Select value={settings.widgetPosition} onValueChange={(v) => save({ widgetPosition: v as WidgetPosition })}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {POSITIONS.map((pos) => (
              <SelectItem key={pos} value={pos}>
                {p.positions[pos]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
    </div>
  );
}
