import { Toaster } from "@/components/ui/sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppData } from "@/hooks/useAppData";
import { useClock } from "@/hooks/useClock";
import { JobsTab } from "./JobsTab";

export default function MainWindow() {
  const { state, error } = useAppData();
  const now = useClock(1000);

  if (error) {
    return (
      <div className="p-6 text-sm text-destructive">
        Não foi possível abrir o banco de dados: {error}
      </div>
    );
  }
  if (!state) return null;

  return (
    <div className="flex h-screen flex-col bg-background">
      <Tabs defaultValue="fontes" className="flex min-h-0 flex-1 flex-col gap-0">
        <TabsList className="mx-4 mt-3 grid w-auto grid-cols-1">
          <TabsTrigger value="fontes">Fontes</TabsTrigger>
        </TabsList>
        <ScrollArea className="min-h-0 flex-1">
          <div className="px-4 pt-3">
            <TabsContent value="fontes">
              <JobsTab data={state.data} now={now} />
            </TabsContent>
          </div>
        </ScrollArea>
      </Tabs>
      <Toaster position="bottom-center" richColors />
    </div>
  );
}
