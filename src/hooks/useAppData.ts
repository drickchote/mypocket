import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { CoreData } from "@/core/types";
import { DATA_CHANGED } from "@/db/database";
import { latestQuote, loadCoreData, type ExchangeQuote } from "@/db/repo";
import { loadSettings, type Settings } from "@/db/settings";

export interface AppData {
  data: CoreData;
  settings: Settings;
  quote: ExchangeQuote | null;
}

async function fetchAll(): Promise<AppData> {
  const [data, settings, quote] = await Promise.all([loadCoreData(), loadSettings(), latestQuote()]);
  return { data, settings, quote };
}

/** Loads the data from SQLite and reloads it when any window writes something. */
export function useAppData() {
  const [state, setState] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchAll().then(
        (next) => {
          if (!alive) return;
          setState(next);
          setError(null);
        },
        (err) => alive && setError(String(err)),
      );
    void load();
    const unlisten = listen(DATA_CHANGED, () => void load());
    return () => {
      alive = false;
      void unlisten.then((fn) => fn());
    };
  }, []);

  return { state, error };
}
