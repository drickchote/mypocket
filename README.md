# My Pocket

Mostra, em tempo real, quanto você está ganhando enquanto trabalha. O valor sobe segundo a segundo
num widget pequeno e sempre visível; um clique abre a tela de configuração.

O ganho é **calculado** a partir do horário de trabalho de cada fonte de receita e da hora atual
(nada fica contando em segundo plano): se você ligar o computador às 21h, o dia já aparece completo.
A especificação está em [docs/plano.md](docs/plano.md) e as decisões tomadas fora dela em
[DECISIONS.md](DECISIONS.md).

## Pré-requisitos (Ubuntu)

```bash
sudo apt update
sudo apt install -y build-essential curl wget file libssl-dev \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev

# Rust (stable)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"

# Node.js 20 ou mais novo (ex.: via nvm ou o pacote da distribuição)
node -v
```

Depois, na pasta do projeto:

```bash
npm install
```

## Desenvolvimento

```bash
npm run tauri dev
```

A tela principal começa **oculta**: abra-a clicando no widget ou pelo ícone na bandeja
(**Abrir My Pocket**). Para abri-la já no início durante o desenvolvimento:
`MYPOCKET_SHOW_MAIN=1 npm run tauri dev`.

Outros comandos:

| Comando | O que faz |
| --- | --- |
| `npm test` | Testes do núcleo de cálculo (Vitest) |
| `npm run typecheck` | Verificação de tipos (TypeScript) |
| `npm run lint` | ESLint |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Testes do Rust (leitura da cotação) |
| `npm run tauri build` | Gera o `.deb` e o AppImage |
| `npm run install:app` | Gera o `.deb`, instala e abre o app |

## Instalação do .deb

```bash
npm run install:app
```

O script `scripts/install.sh` roda testes, tipos e lint, gera o `.deb`, fecha o app se estiver aberto,
instala por cima da versão atual (pede a senha do sudo) e abre o app. Use `npm run install:app -- --fast`
para pular as verificações. Para fazer à mão:

```bash
npm run tauri build
sudo apt install ./src-tauri/target/release/bundle/deb/My\ Pocket_0.2.0_amd64.deb
```

O app aparece no menu como **My Pocket**. O AppImage fica em
`src-tauri/target/release/bundle/appimage/` (dê permissão de execução com `chmod +x`).

Para desinstalar: `sudo apt remove my-pocket`.

## Uso

- **Fontes**: cadastre quantas fontes de receita quiser (taxa por hora em USD ou BRL, data de início —
  pode ser no passado —, fim opcional, ciclo de pagamento, horário e máximo de horas por dia). Sem
  nenhuma fonte, o link **Criar exemplos** cria o Trabalho 1 e o Trabalho 2 do plano.
- **Ajustes**: horas extras, "Preencher dia" e remoção de horas em dias específicos.
- **Dias úteis**: desmarque feriados e folgas e clique em **Confirmar mês**. Enquanto o mês atual não é
  confirmado, o widget mostra um ponto âmbar.
- **Preferências**: moeda de exibição, período padrão e frequência do widget, cotação, iniciar com o
  sistema e posição do widget.
- **Widget**: arraste para mover (a posição é lembrada); clique para abrir a tela; "Hoje ▾" troca o
  período. A bandeja tem **Mostrar/ocultar widget** e **Sair** (fechar as janelas só as esconde).

## Onde ficam os dados

Tudo é local; só a cotação USD↔BRL vem da internet (AwesomeAPI, com a Frankfurter de reserva).

| Arquivo | Conteúdo |
| --- | --- |
| `~/.config/com.marcos.mypocket/mypocket.db` | Banco SQLite: fontes, taxas, horários, ajustes, calendários, cotações e preferências |
| `~/.config/com.marcos.mypocket/.window-state.json` | Posição e tamanho das janelas |
| `~/.config/autostart/My Pocket.desktop` | Criado só se "Iniciar com o sistema" estiver ligado |

Para começar do zero, feche o app (bandeja → **Sair**) e apague a pasta `~/.config/com.marcos.mypocket`.

## Widget sempre por cima no Ubuntu (Wayland)

Na sessão Wayland padrão do Ubuntu, o GNOME não deixa um app se colocar sempre por cima nem escolher
a própria posição. Por isso o My Pocket se abre pelo **XWayland**: no início do programa, se a variável
`GDK_BACKEND` não estiver definida, ele usa `GDK_BACKEND=x11`. Nada precisa ser configurado.

Se mesmo assim o widget ficar atrás das outras janelas (por exemplo, se você definiu
`GDK_BACKEND=wayland`), use a alternativa do próprio GNOME:

1. Clique no widget para focá-lo.
2. Pressione **Alt+Espaço** para abrir o menu da janela.
3. Escolha **Sempre no topo**.

Isso precisa ser repetido a cada abertura do app.
