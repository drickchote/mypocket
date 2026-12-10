# My Pocket — regras do projeto

App de desktop (Tauri 2 + React + TypeScript + Vite) que mostra em tempo real quanto
você está ganhando, calculado a partir do horário de trabalho de cada fonte de receita.
A especificação é `docs/plano.md`; decisões tomadas fora dela ficam em `DECISIONS.md`.

## Comandos

- `npm test` — Vitest (núcleo de cálculo e utilitários)
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — ESLint
- `npm run tauri dev` — app em desenvolvimento
- `npm run tauri build` — gera `.deb` e AppImage em `src-tauri/target/release/bundle/`
- `npm run install:app` — verifica, gera o `.deb`, fecha o app, instala com sudo e reabre (`-- --fast` pula as verificações)
- Rust: `cargo test --manifest-path src-tauri/Cargo.toml`

## Arquitetura

- `src/core/` — núcleo de cálculo. **Só funções puras**: sem React, sem banco, sem
  `Date.now()`/`new Date()` sem argumentos. A hora atual sempre entra como parâmetro `now`.
  Dinheiro em centavos (taxas são inteiros; resultados podem ter fração de centavo e
  só são arredondados na exibição). Datas no fuso local, com date-fns.
- `src/db/` — acesso ao SQLite via `@tauri-apps/plugin-sql`; converte linhas em tipos do núcleo.
  As migrações ficam em Rust (`src-tauri/src/migrations.rs`).
- `src/lib/` — formatação (pt-BR), relógio, utilitários de UI.
- `src/components/ui/` — componentes shadcn/ui (Tailwind v4).
- `src/windows/` — as duas janelas: `main` (tela de configuração) e `widget`.
- `src-tauri/` — bandeja, autostart, window-state, cotação (comando Rust `fetch_usd_brl`).

## Regras

- Interface em português do Brasil. Use "fonte de receita" (não "trabalho") na UI.
- Nunca usar `fetch` do webview para a internet: a cotação vem do comando Rust.
- Toda mudança de dados emite o evento `data-changed` para sincronizar as janelas.
- Novas regras de cálculo entram em `src/core` com teste.
- Tema escuro, cor principal verde. Não adicione gráficos ao widget.
- No Linux, `main.rs` define `GDK_BACKEND=x11` se não estiver definido (widget sempre por cima).
- O widget tem 320×150 imposto via GTK em `setup_widget` (o GTK força 200 px de altura sem isso).
- O app de desenvolvimento usa a mesma pasta de dados do instalado: `~/.config/com.marcos.mypocket/`.

## Depuração da interface

Em builds de depuração: `MYPOCKET_SHOW_MAIN=1` mostra a tela ao iniciar; `MYPOCKET_EVAL_DIR=<pasta>`
executa cada `<janela>-*.js` colocado na pasta (ex.: `main-1.js`, `widget-1.js`) e
`invoke("debug_log", { message })` imprime no terminal do `tauri dev`.
