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
  echo "cargo não encontrado. Instale o Rust (rustup) e rode de novo." >&2
  exit 1
fi

if [[ "${1:-}" != "--fast" ]]; then
  echo "==> Verificando (testes, tipos, lint)"
  npm test
  npm run typecheck
  npm run lint
fi

version=$(node -p "require('./package.json').version")
deb="src-tauri/target/release/bundle/deb/My Pocket_${version}_amd64.deb"

echo "==> Gerando o .deb da versão ${version}"
npm run tauri build -- --bundles deb

if [[ ! -f "$deb" ]]; then
  echo "Pacote não encontrado: $deb" >&2
  exit 1
fi

# The app lives in the tray and only allows one instance: close it before installing.
if pgrep -x mypocket >/dev/null; then
  echo "==> Fechando o app aberto"
  pkill -x mypocket || true
  for _ in {1..20}; do
    pgrep -x mypocket >/dev/null || break
    sleep 0.25
  done
fi

echo "==> Instalando (pede a senha do sudo)"
sudo apt install -y --reinstall "./$deb"

echo "==> Abrindo o My Pocket"
setsid mypocket >/dev/null 2>&1 < /dev/null &

echo "Pronto: My Pocket ${version} instalado."
