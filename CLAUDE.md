# My Pocket — project rules

Desktop app (Tauri 2 + React + TypeScript + Vite) that shows in real time how much
you are earning, calculated from the work schedule of each income source.
The specification is `docs/plan.md`; decisions made outside it go in `DECISIONS.md`.

## Commands

- `npm test` — Vitest (calculation core and utilities)
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — ESLint
- `npm run tauri dev` — app in development
- `npm run tauri build` — builds `.deb` and AppImage in `src-tauri/target/release/bundle/`
- `npm run install:app` — checks, builds the `.deb`, closes the app, installs with sudo and reopens it (`-- --fast` skips the checks)
- Rust: `cargo test --manifest-path src-tauri/Cargo.toml`

## Architecture

- `src/core/` — calculation core. **Pure functions only**: no React, no database, no
  `Date.now()`/`new Date()` without arguments. The current time always comes in as the `now` parameter.
  Money in cents (rates are integers; results may have fractions of a cent and
  are only rounded for display). Dates in the local time zone, with date-fns.
- `src/db/` — SQLite access via `@tauri-apps/plugin-sql`; converts rows into core types.
  The schema keeps Portuguese names and stored values; `src/db` maps them to the English code
  (`fromDb` and the `*_DB` maps). Migrations live in Rust (`src-tauri/src/migrations.rs`).
- `src/lib/` — formatting (follows the current language), clock, UI utilities.
- `src/i18n/` — UI text (`pt-BR.ts` is the source of truth, `en.ts` is typed against it), language
  detection, `I18nProvider` and `useI18n`.
- `src/components/ui/` — shadcn/ui components (Tailwind v4).
- `src/windows/` — the two windows: `main` (settings window) and `widget`.
- `src-tauri/` — tray, autostart, window-state, exchange rate (Rust command `fetch_usd_brl`).

## Rules

- Code, comments and documents in English.
- The UI is translated (pt-BR and English): never hardcode UI text; add it to both `src/i18n/pt-BR.ts`
  and `src/i18n/en.ts`. Say "fonte de receita" / "income source" (not "trabalho" / "job") in the UI.
- Never use the webview's `fetch` for the internet: the exchange rate comes from the Rust command.
- Every data change emits the `data-changed` event to sync the windows.
- New calculation rules go in `src/core` with a test.
- Dark theme, green as the main color. Do not add charts to the widget.
- Never edit the SQL of an applied migration (sqlx checks its checksum); add a new migration.
- On Linux, `main.rs` sets `GDK_BACKEND=x11` if it is not set (widget always on top).
- The widget is 320×150, imposed via GTK in `setup_widget` (GTK forces a 200 px height without it).
- The development app uses the same data folder as the installed one: `~/.config/com.marcos.mypocket/`.

## UI debugging

In debug builds: `MYPOCKET_SHOW_MAIN=1` shows the main window on startup; `MYPOCKET_EVAL_DIR=<folder>`
runs each `<window>-*.js` placed in the folder (e.g. `main-1.js`, `widget-1.js`) and
`invoke("debug_log", { message })` prints to the `tauri dev` terminal.
