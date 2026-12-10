import Database from "@tauri-apps/plugin-sql";
import { emit } from "@tauri-apps/api/event";

/** Same path registered with the Rust migrations (src-tauri/src/migrations.rs). */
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

/** Event that syncs the windows after any write. */
export const DATA_CHANGED = "data-changed";

export async function notifyChanged(): Promise<void> {
  await emit(DATA_CHANGED);
}

export function nowIso(): string {
  return new Date().toISOString();
}

/**
 * The SQLite schema keeps its original Portuguese column names and stored values (changing them
 * would require rewriting the user's data). These maps translate enum values between the code
 * (English) and the database.
 */
export type DbValues<T extends string> = Record<T, string>;

export function fromDb<T extends string>(map: DbValues<T>, value: string | null | undefined, fallback: T): T {
  return (Object.keys(map) as T[]).find((k) => map[k] === value) ?? fallback;
}
