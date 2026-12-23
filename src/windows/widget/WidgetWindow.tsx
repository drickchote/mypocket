import { useEffect, useRef } from "react";
import NumberFlow from "@number-flow/react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ChevronDown, Wallet } from "lucide-react";
import { saveWindowState, StateFlags } from "@tauri-apps/plugin-window-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  computeSnapshot,
  countsInTotal,
  unconfirmedCurrentMonth,
  type WidgetStatus,
} from "@/core/snapshot";
import type { Period } from "@/core/types";
import { frequencyMs, saveSettings } from "@/db/settings";
import { useAppData, type AppData } from "@/hooks/useAppData";
import { useClock } from "@/hooks/useClock";
import { I18nProvider } from "@/i18n/I18nProvider";
import { resolveLanguage } from "@/i18n/language";
import { useI18n } from "@/i18n/useI18n";
import { centsToUnits, formatDuration, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { applyWidgetPosition } from "./position";

const STATUS_CLASS: Record<WidgetStatus, string> = {
  working: "bg-primary/15 text-primary",
  target_reached: "bg-muted text-muted-foreground",
  off_hours: "bg-muted text-muted-foreground",
};

const PERIODS: Period[] = ["day", "week", "month", "year", "total"];

const DRAG_THRESHOLD = 4;

export default function WidgetWindow() {
  const { state } = useAppData();
  const settings = state?.settings;
  const now = useClock(settings ? frequencyMs(settings) : 1000);
  const position = settings?.widgetPosition;

  // Preset position (screen corner), applied on open and when the preference changes.
  useEffect(() => {
    if (position && position !== "remember") void applyWidgetPosition(position);
  }, [position]);

  // Saves the position after dragging (besides the automatic save on exit).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unlisten = getCurrentWindow().onMoved(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void saveWindowState(StateFlags.POSITION | StateFlags.SIZE), 600);
    });
    return () => {
      clearTimeout(timer);
      void unlisten.then((fn) => fn());
    };
  }, []);

  // Dragging moves the window; a simple click opens the main window.
  const down = useRef<{ x: number; y: number; dragging: boolean } | null>(null);
  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    down.current = { x: e.screenX, y: e.screenY, dragging: false };
  };
  const onMouseMove = (e: React.MouseEvent) => {
    const d = down.current;
    if (!d || d.dragging) return;
    if (Math.abs(e.screenX - d.x) + Math.abs(e.screenY - d.y) > DRAG_THRESHOLD) {
      d.dragging = true;
      void getCurrentWindow().startDragging();
    }
  };
  const onMouseUp = () => {
    const d = down.current;
    down.current = null;
    if (d && !d.dragging) void invoke("open_main");
  };
  const onMouseLeave = () => {
    if (down.current && !down.current.dragging) down.current = null;
  };

  if (!state) return null;

  return (
    <I18nProvider language={resolveLanguage(state.settings.language)}>
      <WidgetCard
        state={state}
        now={now}
        handlers={{ onMouseDown, onMouseMove, onMouseUp, onMouseLeave }}
      />
    </I18nProvider>
  );
}

interface CardHandlers {
  onMouseDown: (e: React.MouseEvent) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseUp: () => void;
  onMouseLeave: () => void;
}

function WidgetCard({ state, now, handlers }: { state: AppData; now: Date; handlers: CardHandlers }) {
  const { t, locale } = useI18n();
  const { settings } = state;
  const usdBrl = state.quote?.value ?? null;
  const period = settings.widgetPeriod;
  const snap = computeSnapshot(state.data, now, period, settings.displayCurrency, usdBrl);
  const unconfirmed = unconfirmedCurrentMonth(state.data, now).length > 0;
  const hasJobs = state.data.jobs.some((j) => !j.archivedAt);
  const hasCounted = state.data.jobs.some(countsInTotal);

  return (
    <div className="h-screen w-screen p-1.5">
      <div
        role="button"
        tabIndex={0}
        title={t.widget.open}
        {...handlers}
        onKeyDown={(e) => e.key === "Enter" && void invoke("open_main")}
        className="relative flex h-full cursor-default flex-col justify-between rounded-2xl border border-white/10 bg-card/95 px-3.5 py-2.5 shadow-lg outline-none"
      >
        {unconfirmed && (
          <span
            title={t.widget.unconfirmed}
            className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-warning ring-2 ring-background"
          />
        )}

        <div className="flex items-center gap-2">
          <span className="flex size-5 items-center justify-center rounded-md bg-primary/15 text-primary">
            <Wallet className="size-3.5" />
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              className="flex items-center gap-0.5 rounded-md px-1 py-0.5 text-xs font-medium text-muted-foreground outline-none hover:bg-muted hover:text-foreground"
            >
              {t.periods.label[period]}
              <ChevronDown className="size-3" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              sideOffset={2}
              className="min-w-24 p-0.5"
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
            >
              <DropdownMenuRadioGroup value={period} onValueChange={(v) => void saveSettings({ widgetPeriod: v as Period })}>
                {PERIODS.map((p) => (
                  <DropdownMenuRadioItem key={p} value={p} className="py-1 text-xs">
                    {t.periods.label[p]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <span
            className={cn(
              "ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
              STATUS_CLASS[snap.status],
            )}
          >
            {t.status[snap.status]}
          </span>
        </div>

        <NumberFlow
          className="text-[34px] leading-none font-semibold text-money tabular"
          value={centsToUnits(snap.totalCents)}
          locales={locale}
          format={{
            style: "currency",
            currency: settings.displayCurrency,
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }}
        />

        <div className="flex flex-col gap-0.5 text-[11px] leading-tight text-muted-foreground">
          <p className="truncate">
            {!hasJobs ? (
              t.widget.noSources
            ) : !hasCounted ? (
              t.widget.noneCounted
            ) : snap.activeJobs.length ? (
              <>
                <span className="text-foreground">{snap.activeJobs.map((j) => j.name).join(", ")}</span>
                {" · "}
                {formatMoney(snap.activeCentsPerMinute, settings.displayCurrency)}/min
              </>
            ) : (
              t.widget.noneWorking
            )}
          </p>
          <p className="truncate">
            {t.widget.counted(formatDuration(snap.minutes), t.periods.suffix[period])}
            {snap.missingRate && <span className="text-warning">{t.widget.noRate}</span>}
          </p>
        </div>
      </div>
    </div>
  );
}
