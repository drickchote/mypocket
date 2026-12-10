import { useEffect } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppData } from "@/hooks/useAppData";
import { useClock } from "@/hooks/useClock";
import { useQuoteScheduler } from "@/hooks/useQuoteScheduler";
import { saveSettings } from "@/db/settings";
import { autostartEnabled, setAutostart } from "@/lib/autostart";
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

  if (error) {
    return (
      <div className="p-6 text-sm text-destructive">Não foi possível abrir o banco de dados: {error}</div>
    );
  }
  if (!state) return null;
  const { data, settings, quote } = state;

  return (
    <div className="h-screen bg-background">
      <ScrollArea className="h-full">
        <div className="flex flex-col gap-3 p-4">
          <Summary data={data} now={now} currency={settings.displayCurrency} quote={quote} />
          <Tabs defaultValue="sources" className="gap-3">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="sources">Fontes</TabsTrigger>
              <TabsTrigger value="adjustments">Ajustes</TabsTrigger>
              <TabsTrigger value="workdays">Dias úteis</TabsTrigger>
              <TabsTrigger value="preferences">Preferências</TabsTrigger>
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
                      toast.error(`Não foi possível alterar o início com o sistema: ${String(err)}`);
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
