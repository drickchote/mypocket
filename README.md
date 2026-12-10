# My Pocket

Shows, in real time, how much you are earning while you work. The value goes up second by second
in a small, always-visible widget; one click opens the settings window.

Earnings are **calculated** from the work schedule of each income source and the current time
(nothing keeps counting in the background): if you turn the computer on at 9pm, the day already shows complete.
The specification is in [docs/plan.md](docs/plan.md) and the decisions made outside it in
[DECISIONS.md](DECISIONS.md).

## Screenshots

The widget, always on top of the other windows:

![The widget showing today's earnings, the source counting now and the time counted today](docs/screenshots/widget.png)

Clicking the widget opens the main window, with the summary and the Sources, Adjustments, Workdays and
Preferences tabs:

<p>
  <img src="docs/screenshots/main-window.png" alt="Main window with today's earnings, the per-source table and the Sources tab" width="380">
  <img src="docs/screenshots/widget-and-main-window.png" alt="The widget above the main window" width="380">
</p>

## Prerequisites (Ubuntu)

```bash
sudo apt update
sudo apt install -y build-essential curl wget file libssl-dev \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev

# Rust (stable)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"

# Node.js 20 or newer (e.g. via nvm or the distribution's package)
node -v
```

Then, in the project folder:

```bash
npm install
```

## Development

```bash
npm run tauri dev
```

The main window starts **hidden**: open it by clicking the widget or from the tray icon
(**Open My Pocket**). To open it right at startup during development:
`MYPOCKET_SHOW_MAIN=1 npm run tauri dev`.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Calculation core tests (Vitest) |
| `npm run typecheck` | Type checking (TypeScript) |
| `npm run lint` | ESLint |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Rust tests (exchange rate parsing) |
| `npm run tauri build` | Builds the `.deb` and the AppImage |
| `npm run install:app` | Builds the `.deb`, installs it and opens the app |

## Installing the .deb

```bash
npm run install:app
```

The `scripts/install.sh` script runs tests, types and lint, builds the `.deb`, closes the app if it is open,
installs over the current version (asks for the sudo password) and opens the app. Use `npm run install:app -- --fast`
to skip the checks. To do it by hand:

```bash
npm run tauri build
sudo apt install ./src-tauri/target/release/bundle/deb/My\ Pocket_0.2.0_amd64.deb
```

The app shows up in the menu as **My Pocket**. The AppImage is in
`src-tauri/target/release/bundle/appimage/` (make it executable with `chmod +x`).

To uninstall: `sudo apt remove my-pocket`.

## Usage

- **Sources**: register as many income sources as you want (hourly rate in USD or BRL, start date —
  it can be in the past —, optional end, pay cycle, schedule and max hours per day). With
  no source, the **Create examples** link creates the plan's Job 1 and Job 2. The checkbox on each
  card turns the source on/off in the totals (off = planned only).
- **Adjustments**: overtime, "Fill day" and removing hours on specific days.
- **Workdays**: unmark holidays and days off and click **Confirm month**. While the current month is not
  confirmed, the widget shows an amber dot.
- **Preferences**: language (Português or English), display currency, default widget period and frequency,
  exchange rate, launch at login and widget position.
- **Widget**: drag to move it (the position is remembered); click to open the main window; "Today ▾" switches the
  period. The tray has **Show/hide widget** and **Quit** (closing the windows only hides them).

## Where the data lives

Everything is local; only the USD↔BRL exchange rate comes from the internet (AwesomeAPI, with Frankfurter as a fallback).

| File | Content |
| --- | --- |
| `~/.config/com.marcos.mypocket/mypocket.db` | SQLite database: sources, rates, schedules, adjustments, calendars, exchange rates and preferences |
| `~/.config/com.marcos.mypocket/.window-state.json` | Position and size of the windows |
| `~/.config/autostart/My Pocket.desktop` | Created only if "Launch at login" is on |

To start from scratch, close the app (tray → **Quit**) and delete the `~/.config/com.marcos.mypocket` folder.

## Widget always on top on Ubuntu (Wayland)

In Ubuntu's default Wayland session, GNOME does not let an app keep itself always on top nor choose
its own position. That is why My Pocket opens through **XWayland**: at program startup, if the
`GDK_BACKEND` variable is not set, it uses `GDK_BACKEND=x11`. Nothing needs to be configured.

If the widget still ends up behind other windows (for example, if you set
`GDK_BACKEND=wayland`), use GNOME's own alternative:

1. Click the widget to focus it.
2. Press **Alt+Space** to open the window menu.
3. Choose **Always on Top**.

This has to be repeated every time the app is opened.
