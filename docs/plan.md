# My Pocket — App plan

Dec 9, 2026 · @Marcos Adriano Pereira dos Santos

## Overview

My Pocket shows, in real time, how much you are earning while you work, regardless of when the payment lands. The value goes up second by second in a small, always-visible widget; one click opens the settings window.

The app solves a mismatch: job 1 only pays at the end of the month and job 2 every 15 days, but the money is earned with every minute worked. Watching that value grow is motivating and answers questions like "how much is my minute worth?" and "how much did I earn today?".

What the app does, in short:

- Calculates each job's earnings for the day from the configured work schedule and the current time.
- Stops counting once the day's max hours are reached.
- Shows how much your minute, hour, day and month are worth, and how much has already accumulated until the next payment.
- Accepts adjustments on specific days, shows values in USD or BRL and tracks the workdays of each month.

## Assumptions

The plan starts from the assumptions below; those marked "to confirm" change numbers or scope if they are wrong.

| Topic | Adopted assumption | Status |
| --- | --- | --- |
| Income sources | As many as needed, registered through the CRUD; each with its own rate, currency, schedule, start date and pay cycle. Jobs 1 and 2 in this document are just examples | Confirmed |
| Simultaneous jobs | Yes: every job whose schedule includes the current moment counts together; overlapping schedules only trigger a warning when saving | Confirmed |
| Currency | Each job has the currency of its income (USD or BRL); display in USD or BRL uses the exchange rate from the internet, fetched every 1 h, or the last saved one when offline | Confirmed |
| Platform | Cross-platform desktop app (Linux, Windows, macOS), with Ubuntu as the main target | Confirmed |
| Counting method | Calculated from each job's work schedule and the current time, in the local time zone; nothing is recorded or keeps counting in the background | Confirmed |
| Data | Everything local on the computer, no account or server; only the exchange rate comes from the internet | Proposal |

Example of how much each unit of time is worth, with two rates used in the examples of this document:

| Example source | Per hour | Per minute | Per second | 8 h day |
| --- | --- | --- | --- | --- |
| Job 1 | USD 25.00 | USD 0.4167 | USD 0.00694 | USD 200.00 |
| Job 2 | USD 17.50 | USD 0.2917 | USD 0.00486 | USD 140.00 |

## Calculation rules

Earnings are calculated, not counted: on every update the app crosses each job's work schedule with the current time, in the local time zone. Nothing needs to keep running; if you turn the computer on at 9pm, the day already shows as closed.

```latex
\text{earnings}_{\text{job}} = \text{rate} \times \min\left( \text{work window so far},\ \text{max hours per day} \right) + \text{adjustments}
```

Example with job 1, a single window from 9am to 6pm, max 8 h and USD 25.00/h:

| Time you look | Counted time | Day's earnings |
| --- | --- | --- |
| 08:00 | 0 h | USD 0.00 |
| 12:30 | 3 h 30 min | USD 87.50 |
| 17:00 | 8 h (hits the max) | USD 200.00 |
| 21:00, computer just turned on | 8 h | USD 200.00 |

1. **Start date**: each job has a start date, which can be in the past; the calculation counts every day from it until today. An optional end date ends a job without deleting its history.
2. **Work window**: one or more intervals per weekday (e.g. 9am–12pm and 1pm–6pm); nothing counts outside them.
3. **Days that count**: the workdays of each month's calendar. A month without a confirmed calendar uses the job's default (e.g. Monday to Friday); the alert only shows for the current month, and past months can be corrected later.
4. **Daily cap**: once the day's max hours are reached, the job stops counting, even with the window open. This is what prevents inflated earnings.
5. **Jobs at the same time**: all jobs with an open window at that moment count together; the widget shows the sum.
6. **Widget periods**: today (default), week (Monday to Sunday), calendar month and year. Each sums the period's days until now, starting from each job's start date.
7. **Update frequency**: only changes the display. In "real time" the value is redrawn every second; in "every 15 min" it jumps to the exact value, with the counting-up animation between the old and the new one.
8. **Past days**: same formula, with the end of the day in place of "now". Whole months are calculated without the app having been open.
9. **Accumulated until payday**: sum of the days since each job's last payment (month or fortnight), with the date of the next payment.
10. **Month projection**: workdays × hours per day (capped at the max) × rate.
11. **Time zone**: always the system's local time zone; the day turns over at local midnight.

Insights shown on screen: value of the minute, the hour and the day; today's earnings; accumulated until the next payment; month projection.

## Widget mode

The widget is a small window (about 320 × 140 px), borderless, always on top of the others and draggable, in the dark look with green from the Lovable reference, but without a chart.

&#91;embedded content: widget states · today, month, off hours\]

The widget has no chart and no buttons: only the value of the period chosen in the selector, the jobs within their schedule and the value of the minute.

Content, from top to bottom:

- Icon, period selector ("Today ▾") and the status badge: WORKING (green) when some job is inside its window; TARGET REACHED or OFF HOURS (gray) when not.
- Large value for the chosen period (default: today), summing all jobs, in the display currency (USD or BRL), in green, with the money-rising animation (digits rolling like an odometer).
- A small line with the jobs counting now, the combined value of the minute and the time counted today (e.g. "Job 1 · USD 0.42/min · 5 h 41 min").

**Period selector**: Today (default), Week, Month or Year. The choice is saved; when switching, the value animates to the new period's total and the small line starts showing the time counted in it.

Behavior:

- **Click on the body**: opens the settings window.
- **Workdays alert**: an amber dot in the corner when the current month has not been confirmed.
- **Tray/menu bar icon**: shows or hides the widget and opens the main window.

## Window mode

The window opens at the size of a modal (about 480 × 640 px), with a summary at the top and four tabs. The day chart, like the reference's, is optional in the summary.

**Summary (top)**: today's earnings, value of the minute and the hour, accumulated until each job's next payment and the exchange rate in use, with the time it was fetched.

| Tab | What it has | Details |
| --- | --- | --- |
| Jobs | CRUD: create, edit, archive and delete. Fields: name, color, income currency (USD or BRL), hourly rate, start date (can be in the past) and optional end date, pay cycle and pay date, work schedule (weekdays + one or more intervals) and max hours per day | Overlapping another job's schedule is allowed; a warning only appears when saving |
| Adjustments | Exceptions to the schedule: overtime on a day (date, start and end or duration), "Fill day" to count a day outside the calendar as a full day, and removing hours on a half-worked day | Month list with edit and delete; the max hours still apply |
| Workdays | Month calendar per job, pre-marked from the schedule's weekdays, to unmark holidays and days off | "Confirm month" button; without confirmation, an alert in the widget and in this tab |
| Preferences | Display currency (USD or BRL), default widget period, widget update frequency (real time, or every X minutes, hours or days), exchange rate interval (default 1 h), "Update rate" button, launch at login and widget position | Offline, the last saved rate applies, with its date in view |

**Overlap warning**, shown when saving a job: "This schedule overlaps with Job 1 on Mon–Fri, 9am–12pm. Both will be counted at the same time." Buttons: Save anyway · Back.

**Currency conversion**: when the income currency differs from the display currency, the value shown is earnings × the USD→BRL rate (or its inverse). The rate comes from AwesomeAPI (USD-BRL pair, no key), with Frankfurter as a fallback, and is saved for offline use.

## Data model

Seven local tables, no sessions table: the time worked comes from the schedule, not from start and end records. Money is stored in cents (integers); work schedules are stored as clock time (09:00), read in the local time zone; adjustments store full date and time.

The table and column names below are the actual (Portuguese) names in the SQLite schema.

| Table | Main fields | Note |
| --- | --- | --- |
| job | id, nome (name), cor (color), moeda (currency: USD or BRL), data\_inicio (start date), data\_fim (end date), ciclo\_pagamento (pay cycle), dia\_pagamento (pay day), max\_horas\_dia (max hours per day), arquivado\_em (archived at) | The Jobs tab's CRUD |
| job\_rate | job\_id, taxa\_hora\_centavos (hourly rate in cents), vigente\_desde (effective from) | Rate history: a raise does not change past days |
| job\_schedule | job\_id, dia\_semana (weekday), inicio (start), fim (end) | One or more intervals per day |
| adjustment | id, job\_id, data (date), tipo (kind: extra, preencher\_dia = fill day, remover = remove), inicio and fim or minutos | Exceptions to the schedule |
| month\_calendar | job\_id, ano\_mes (year-month), dias\_uteis (workdays), confirmado\_em (confirmed at) | empty confirmado\_em = alert |
| exchange\_rate | par (pair: USD-BRL), valor (value), buscado\_em (fetched at), fonte (source) | The last row is the offline rate |
| settings | moeda\_exibicao (display currency), periodo\_widget (widget period: dia, semana, mes, ano), frequencia (mode, value), intervalo\_cotacao\_min (60), iniciar\_com\_sistema (launch at login), posicao\_widget (widget position) | A single row |

**Initial seed**: on first launch the app can create the two example jobs below. They are regular records, editable and removable in the Jobs tab, where new income sources are registered.

| Job | Currency | Rate | Cycle | Schedule and max |
| --- | --- | --- | --- | --- |
| Job 1 | USD | 25.00/h | Monthly | Mon–Fri, 9am–6pm, max 8 h (default to adjust) |
| Job 2 | USD | 17.50/h | Biweekly | Mon–Fri, 9am–6pm, max 8 h (default to adjust) |

In the seed, the start date is the installation day; replace it with the real date for the retroactive calculation.

## Platform and architecture

Recommendation: a Tauri 2 desktop app with React and TypeScript. The same code produces .deb and AppImage for Ubuntu and installers for Windows and macOS; the widget is its own floating window, not a native system widget.

Why not a native widget: Ubuntu's GNOME has no desktop widgets, and those of macOS and Windows 11 update at intervals controlled by the system, without continuous animation. Its own window guarantees the chosen frequency and the value animation on all three systems.

| Option | Advantage | Disadvantage |
| --- | --- | --- |
| Tauri 2 + React (recommended) | Installer of a few MB, little memory, Mac, Windows and Linux with the same code | Native parts in Rust |
| Electron + React | Everything in JavaScript, lots of documentation | About 100 MB and more memory for an app that stays open all day |
| Native (SwiftUI or WinUI) | Perfect integration with the system | One app per operating system |

**On Ubuntu**: the default session is Wayland, and there GNOME does not let an app keep itself always on top nor choose its own position. The default path is to open the app through XWayland (GDK\_BACKEND=x11 in the launcher), where both work. The alternative is to turn on "Always on Top" from the window menu (Alt+Space) on every launch. The tray icon uses AppIndicator, which Ubuntu already ships enabled.

Parts of the app:

- **Calculation core** (pure TypeScript, no UI): receives jobs, schedules, adjustments, calendar, exchange rate and the current time, and returns earnings, accumulated values and projections. It is a pure function, with automated tests.
- **Clock**: calls the core at the chosen frequency and at midnight; it keeps no state.
- **Widget window** and **main window**: two windows of the same app, synced through the same state.
- **Storage**: local SQLite.
- **USD↔BRL exchange rate**: fetched every 1 h (configurable) and through the "Update rate" button; offline, uses the last saved one.
- **Tray icon**: show or hide the widget, open the main window, quit.

&#91;embedded content: architecture · 7 parts around the core\]

The windows calculate nothing on their own: they ask the core for the values, which derives everything from the schedules stored in SQLite.

## Roadmap

The MVP delivers the jobs CRUD and the widget with the day's sum on Ubuntu; currency and month tracking come next. Each stage ends with the app in use in your day-to-day.

**Stage 1 — MVP: calculation and widget**

- [ ] Calculation core with tests (work window, daily cap, day turnover, local time zone)
- [ ] Jobs CRUD with retroactive start date, schedule, max hours and overlap warning, plus the seed of the two jobs
- [ ] Floating widget with period selector (today, week, month, year) and odometer animation
- [ ] Window with summary and Jobs tab
- [ ] Local SQLite and .deb and AppImage packages, with a launcher through XWayland

**Stage 2 — Currency and month tracking**

- [ ] Display currency USD or BRL, exchange rate every 1 h, "Update rate" button and offline rate
- [ ] Configurable update frequency
- [ ] Workday calendar with confirmation and alert
- [ ] Adjustments: overtime, "Fill day" and removing hours
- [ ] Accumulated until the next payment and month projection

**Stage 3 — Finishing touches**

- [ ] Day chart in the window (optional)
- [ ] Launch at login and tray icon
- [ ] Installers for Windows and macOS

## Risks and open decisions

The biggest risk on Ubuntu is the widget not staying on top of the other windows. Since earnings come from the schedule and the daily cap, there is no risk of lost or inflated counting.

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Wayland prevents "always on top" | The widget disappears behind the windows | Launch through XWayland; alternative: "Always on Top" in the window menu |
| Configured schedule differs from the one worked | Earnings differ from reality | Per-day adjustments |
| No internet or exchange rate API down | Outdated converted value | Last saved rate, with its date in view, and a fallback API |
| Rate change | History recalculated wrongly | Rate history with effective dates |
| Overlap registered by mistake | Hours counted twice | Warning when saving; daily cap per job |
| Heavy animation | Battery and CPU in an app open all day | CSS animation, stopped when the widget is hidden |

There are no open decisions at the moment.
