# PLAN — implementation steps

Each step ends with a commit. Status: all steps done.

1. **Documents** — CLAUDE.md, PLAN.md, DECISIONS.md.
2. **Core + tests** (`src/core`)
   - types, date utilities (date-fns, local time zone), intervals (union/subtraction)
   - per-source day calculation: window, workdays/calendar, adjustments, daily cap, effective rate
   - periods (today, Mon–Sun week, month, year), widget snapshot, status (working / target reached / off hours)
   - payment (monthly/biweekly), accumulated until payday, month projection
   - schedule overlap, USD↔BRL conversion
   - Vitest with all the required cases
3. **Database + sources CRUD**
   - tauri-plugin-sql with migrations (the plan's 7 tables)
   - `src/db` with repositories; Tailwind v4 + shadcn/ui; Sources tab (create, edit, archive, delete,
     rate history, overlap warning, empty state + "Create examples")
4. **Main window** (480×640, hidden at startup)
   - summary (today, minute/hour, accumulated until payday, projection, exchange rate)
   - Adjustments, Workdays and Preferences tabs
5. **Widget** (≈320×150, borderless, transparent, always on top, out of the taskbar)
   - period selector, status badge, NumberFlow, line with the active sources, counted time,
     amber dot for an unconfirmed month, click opens the main window, drag, window-state
6. **Exchange rate** — Rust command (AwesomeAPI + Frankfurter as fallback), scheduling, offline
7. **Tray and autostart** — menu (show/hide widget, open, quit), autostart plugin
8. **Packaging** — icons, .deb and AppImage, README; `npm test`, typecheck, lint, `tauri build`
