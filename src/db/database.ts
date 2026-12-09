import Database from "@tauri-apps/plugin-sql";
import { emit } from "@tauri-apps/api/event";

/** Mesmo caminho registrado nas migrações em Rust (src-tauri/src/migrations.rs). */
export const DB_URL = "sqlite:mypocket.db";

let dbPromise: Promise<Database> | null = null;

export function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = Database.load(DB_URL).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

/** Evento que sincroniza as janelas depois de qualquer gravação. */
export const DATA_CHANGED = "data-changed";

export async function notifyChanged(): Promise<void> {
  await emit(DATA_CHANGED);
}

export function nowIso(): string {
  return new Date().toISOString();
}
