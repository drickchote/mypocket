#!/usr/bin/env bash
# Builds the My Pocket .deb, installs it over the current version and opens the app.
# Usage: npm run install:app            (tests, types and lint before building)
#        npm run install:app -- --fast (skips the checks)
set -euo pipefail

cd "$(dirname "$0")/.."

# Terminals that did not read ~/.profile (e.g. VS Code's) may not have cargo on the PATH.
if ! command -v cargo >/dev/null && [[ -f "$HOME/.cargo/env" ]]; then
  # shellcheck source=/dev/null
  . "$HOME/.cargo/env"
fi
if ! command -v cargo >/dev/null; then
  echo "cargo not found. Install Rust (rustup) and run again." >&2
  exit 1
fi

if [[ "${1:-}" != "--fast" ]]; then
  echo "==> Checking (tests, types, lint)"
  npm test
  npm run typecheck
  npm run lint
fi

version=$(node -p "require('./package.json').version")
deb="src-tauri/target/release/bundle/deb/My Pocket_${version}_amd64.deb"

echo "==> Building the .deb for version ${version}"
npm run tauri build -- --bundles deb

if [[ ! -f "$deb" ]]; then
  echo "Package not found: $deb" >&2
  exit 1
fi

# The app lives in the tray and only allows one instance: close it before installing.
if pgrep -x mypocket >/dev/null; then
  echo "==> Closing the running app"
  pkill -x mypocket || true
  for _ in {1..20}; do
    pgrep -x mypocket >/dev/null || break
    sleep 0.25
  done
fi

echo "==> Installing (asks for the sudo password)"
sudo apt install -y --reinstall "./$deb"

echo "==> Opening My Pocket"
setsid mypocket >/dev/null 2>&1 < /dev/null &

echo "Done: My Pocket ${version} installed."
