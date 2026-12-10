import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppData } from "@/hooks/useAppData";
import { useClock } from "@/hooks/useClock";
import { useQuoteScheduler } from "@/hooks/useQuoteScheduler";
import { saveSettings } from "@/db/settings";
import { autostartEnabled, setAutostart } from "@/lib/autostart";
import { I18nProvider } from "@/i18n/I18nProvider";
import { messages, resolveLanguage } from "@/i18n/language";
import { useI18n } from "@/i18n/useI18n";
import type { AppData } from "@/hooks/useAppData";
import { AdjustmentsTab } from "./AdjustmentsTab";
import { CalendarTab } from "./CalendarTab";
import { JobsTab } from "./JobsTab";
import { PreferencesTab } from "./PreferencesTab";
import { QuoteSection } from "./QuoteSection";
import { Summary } from "./Summary";

export default function MainWindow() {
  const { state, error } = useAppData();
  const now = useClock(1000);
  useQuoteScheduler(state?.quote, state?.settings.quoteIntervalMin);
  const savedAutostart = state?.settings.autostart;

  // The preference follows the system's actual state (the user may have removed the shortcut).
  useEffect(() => {
    if (savedAutostart === undefined) return;
    void autostartEnabled().then((actual) => {
      if (actual !== savedAutostart) void saveSettings({ autostart: actual });
    });
  }, [savedAutostart]);

  const language = resolveLanguage(state?.settings.language ?? null);

  // The tray menu belongs to Rust; the main window (always alive, even hidden) keeps its text in sync.
  const loaded = state !== null;
  useEffect(() => {
    if (!loaded) return;
    const t = messages(language).tray;
    void invoke("set_tray_labels", { labels: { open: t.open, toggle: t.toggleWidget, quit: t.quit } }).catch(() => {});
  }, [language, loaded]);

  if (error) {
    return <div className="p-6 text-sm text-destructive">{messages(language).main.dbError(error)}</div>;
  }
  if (!state) return null;

  return (
    <I18nProvider language={language}>
      <MainContent state={state} now={now} />
    </I18nProvider>
  );
}

function MainContent({ state, now }: { state: AppData; now: Date }) {
  const { t } = useI18n();
  const { data, settings, quote } = state;

  return (
    <div className="h-screen bg-background">
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-3 p-4">
          <Summary data={data} now={now} currency={settings.displayCurrency} quote={quote} />
          <Tabs defaultValue="sources" className="gap-3">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="sources">{t.main.tabs.sources}</TabsTrigger>
              <TabsTrigger value="adjustments">{t.main.tabs.adjustments}</TabsTrigger>
              <TabsTrigger value="workdays">{t.main.tabs.workdays}</TabsTrigger>
              <TabsTrigger value="preferences">{t.main.tabs.preferences}</TabsTrigger>
            </TabsList>
            <TabsContent value="sources">
              <JobsTab data={data} now={now} />
            </TabsContent>
            <TabsContent value="adjustments">
              <AdjustmentsTab data={data} now={now} />
            </TabsContent>
            <TabsContent value="workdays">
              <CalendarTab data={data} now={now} currency={settings.displayCurrency} usdBrl={quote?.value ?? null} />
            </TabsContent>
            <TabsContent value="preferences">
              <PreferencesTab settings={settings} extras={{
                  quoteSection: <QuoteSection quote={quote} />,
                  onAutostartChange: async (enabled) => {
                    try {
                      await setAutostart(enabled);
                    } catch (err) {
                      toast.error(t.main.autostartError(String(err)));
                      throw err;
                    }
                  },
                }} />
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>
      <Toaster position="bottom-center" richColors />
    </div>
  );
}
