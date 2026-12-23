# Decisions

Decisions made where `docs/plan.md` was not explicit. Each one with its reason.

## Calculation

1. **Internal unit**: the core works in clock minutes (with fraction) and returns seconds and
   cents with fraction. Rates are stored as whole cents per hour; rounding to cents only happens
   when formatting. This way the value goes up smoothly second by second.
2. **Clock time**: "now" is converted to local clock minutes (`getHours()*60 + ...`), and so are
   the schedules (09:00). On a daylight saving day the counted time follows the clock.
3. **Intervals crossing midnight** are not accepted (end > start, max end 24:00).
   A 10pm–6am shift is registered as 22:00–24:00 on one day and 00:00–06:00 on the next.
4. **Overlapping intervals within the same source** are merged (they do not count twice). Across
   different sources they count together, as the plan says.
5. **Adjustments** (the daily cap still applies to all of them):
   - *Overtime* with start–end: the interval is merged into the day's window (counts in real time, and
     counts even on a non-working day). With a duration: the minutes count in full as soon as the day starts.
   - *Fill day*: the day is worth a "full day" = min(max hours, longest daily shift in the schedule),
     counted in full from the start of the day, even outside the calendar.
   - *Remove hours* with start–end: the interval is taken out of the window. With a duration: lowers
     the day's target (`min(cap, shift) − minutes`), so the day stops counting earlier.
6. **Month calendar**: the marked days only apply after "Confirm month". Without confirmation, the
   schedule's weekdays apply (including for past months). Editing an already confirmed month keeps it
   confirmed. Only weekdays with a schedule can be marked; to work on a day without a schedule
   use the "Fill day" or "Overtime" adjustment.
7. **Rate history**: for each day the rate with the greatest `vigente_desde` (effective from) ≤ day
   applies. Days before the first effective date use the first rate. When changing the rate in the
   form, you pick "effective from" (default: today); rates registered after that date are replaced
   by the new one.
8. **End date** is inclusive. **Archived sources** leave all calculations and the widget until they
   are unarchived (the history stays in the database).
9. **Pay cycle**: *monthly* pays on `dia_pagamento` (pay day, capped at the last day of the month);
   *biweekly* pays on `dia_pagamento` (1–15) and 15 days later; with day 15, the second date is the
   last day of the month. The **accumulated** value sums from the day after the last payment
   (strictly before today) until now; on the pay day itself, "next payment" is today.
10. **Month projection**: sums, for each day of the current month, the value of the full day (workdays,
    adjustments and cap applied) × effective rate.
11. **Time counted in the period**: sum of each source's time (two simultaneous sources for 1 h = 2 h),
    because it is the billed time.
12. **Widget badge**: WORKING if some source is counting now; otherwise TARGET REACHED if some
    source reached the day's target today; otherwise OFF HOURS.
13. **No saved exchange rate**: values in a currency different from the display one are left out of
    the sum and the screen warns "no exchange rate" — we do not invent a rate.

## Interface

14. The UI says "income source" (**Sources** tab) instead of "Jobs", following the request that
    any source can be registered.
15. **Schedule in the form**: weekdays + one or more intervals applied to all the marked days
    (the database accepts different schedules per day, but the form does not expose that).
16. **Seed**: not automatic; the empty state offers "Create examples" (the plan's Job 1 and 2,
    start = today).
17. **Currency** formatted for the interface language: pt-BR `US$ 25,00 / R$ 25,00`, English `$25.00 / R$25.00`.
18. **Dates and times**: text fields with a `dd/mm/yyyy` (pt-BR) or `mm/dd/yyyy` (English) and `HH:MM` (24 h) mask. WebKitGTK's native
    inputs follow the system locale (on an English Ubuntu they show mm/dd and AM/PM) and show a
    date even when empty.
19. **Update frequency** only applies to the widget; the main window updates every second.
    The clock also fires at midnight and stops while the window is hidden.

## Platform and packaging

20. **Widget size on Linux**: the GtkWindow has a natural height of 200 px and ignores the 150 px from
    the config; the size is imposed through GTK in `setup` (`set_size_request`/`resize`). "Always on
    top" is reapplied 800 ms after the window appears.
21. **Widget's first position**: top-right corner of the primary monitor; after that, the position
    saved by tauri-plugin-window-state applies (it only stores position and size, never
    visibility, so the main window always starts hidden). The position is also saved right after
    each drag. The "Widget position" preference with a fixed corner moves the widget there on every
    launch.
22. **Close = hide**: closing any window only hides it; quitting is through the tray. On Linux a click
    on the tray icon always opens the menu (AppIndicator); on other systems a left click opens the main window.
23. **Single instance** (tauri-plugin-single-instance): opening the app again shows the window of the
    already running instance, avoiding two widgets when autostart and the app menu compete.
24. **Exchange rate**: Rust command `fetch_usd_brl` with reqwest (rustls), trying AwesomeAPI and then
    Frankfurter (two addresses). Scheduling runs in the main window (which exists hidden all the
    time), checks every minute whether the interval has passed and, after a failure, waits 5 min.
25. **Writes without transactions**: the SQL plugin uses a connection pool, so `BEGIN/COMMIT` in
    separate calls is not reliable. Writes are sequential and small.
26. **Linux packages**: `targets` = `deb` and `appimage`. Windows/macOS installers are left for
    Stage 3 of the roadmap (the code does not depend on Linux, except the GTK tweak under `#[cfg]`).
27. **Debugging tools** (debug builds only): `MYPOCKET_SHOW_MAIN=1` opens the main window on
    startup and `MYPOCKET_EVAL_DIR=<folder>` runs `<window>-*.js` files in the matching window,
    used to test the UI without a mouse. The `debug_log` command does nothing in release.

## After the first version

28. **Source counted in the total** (`job.ativo` column, migration 2, default 1): the checkbox on the
    Sources tab card turns the source on/off in the widget and summary totals, the counted time, the
    status badge, the unconfirmed-month alert and the overlap warning. The per-day calculation does
    not change, so the Workdays tab keeps showing the projection of a source that is off: useful
    for planning new income. Archived sources have no checkbox (they are already out of everything).
29. **Forward-only migrations**: tauri-plugin-sql (sqlx) refuses a database with a migration the
    binary does not know. After opening the database with a new version, the old version of the app
    can no longer open it.
30. **Total row in the summary**: with 2 or more sources in the summary table, a "Total" row appears
    with the sum of each column in the display currency (`sumInsights`). Without an exchange rate,
    sources in the other currency are left out of the sum, as in the widget.
31. **Code in English, schema in Portuguese**: the code, comments and documents are in English, but
    the SQLite schema keeps its original Portuguese table/column names and stored enum values
    (`mensal`, `preencher_dia`, `tempo_real`, `sup_dir`...). Renaming them would mean rewriting the
    user's data and rebuilding tables with `CHECK` constraints. `src/db` maps the values between the
    two (`fromDb` and the `*_DB` maps). The SQL of an applied migration is never edited (sqlx checks
    its checksum); only the descriptions were translated.
32. **Interface language** (`settings.idioma`, migration 3): Portuguese (Brazil) or English, chosen in
    Preferences. NULL = follow the system language (`navigator.language`: `pt*` → Portuguese,
    anything else → English). The migration sets `pt-BR` on databases that already have sources, so
    current users see no change. The text lives in `src/i18n` as typed dictionaries (no library):
    `en.ts` is typed against `pt-BR.ts`, so a missing key fails the typecheck, and a test checks
    that both have the same keys. Formatting helpers (`src/lib/format.ts`) read the window's
    language, set by `I18nProvider`; English formats money as `$1,234.56`, dates as `MM/dd/yyyy`
    and hours as `9am–6pm`. Money input accepts both `25,50` and `25.50` in either language. The
    tray menu is Rust's: the main window sends the translated labels with the `set_tray_labels`
    command (it starts in Portuguese until the main window loads). Example sources are created with
    names in the current language. User data (source names) is never translated.
33. **No "until payday" column**: the summary table no longer shows the amount accumulated since
    the last payment (item 9 of the plan). Payment usually happens in the following month, and each
    company has its own rules, so a sum based only on the pay day and cycle was misleading. The
    source's pay cycle and day are still stored and shown on its card.
34. **Monthly salary** (`job_rate.unidade`, migration 4: `hora` or `mes`): each rate is registered per
    hour or per month, and the amount stays in `taxa_hora_centavos` (the name is older than this
    option). With a monthly salary, the hour is worth salary ÷ the month's planned hours (workdays of
    the calendar × shift, capped at the daily max), so the hour varies from month to month but a full
    month always adds up to the salary; a fixed divisor (e.g. 220 h) would not. Consequences: a
    holiday unmarked in Workdays raises the hour and keeps the salary; adjustments stay out of the
    planned hours, so overtime adds to the salary and removed hours reduce it; a source that starts
    or ends mid-month earns a proportional part. The unit belongs to the rate, not to the source, so
    the history can mix both.
35. **"Total" widget period** (`settings.periodo_widget = 'total'`, no migration: the column has no
    `CHECK`): sums everything each counted source earned from its start date until now. The range
    starts at the earliest start among the counted sources; archived or unchecked sources stay out,
    as in the other periods. Finished days are memoized in the data index (they no longer depend on
    the clock), so the widget does not walk years of days every second.
