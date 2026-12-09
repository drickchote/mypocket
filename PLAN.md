# PLAN — passos de implementação

Cada etapa termina com um commit. Status: todas as etapas concluídas.

1. **Documentos** — CLAUDE.md, PLAN.md, DECISIONS.md.
2. **Núcleo + testes** (`src/core`)
   - tipos, utilitários de data (date-fns, fuso local), intervalos (união/subtração)
   - cálculo do dia por fonte: janela, dias úteis/calendário, ajustes, teto diário, taxa vigente
   - períodos (hoje, semana seg–dom, mês, ano), snapshot do widget, estado (no horário / meta batida / fora)
   - pagamento (mensal/quinzenal), acumulado até o pagamento, projeção do mês
   - sobreposição de horários, conversão USD↔BRL
   - Vitest com todos os casos obrigatórios
3. **Banco + CRUD de fontes**
   - tauri-plugin-sql com migrações (7 tabelas do plano)
   - `src/db` com repositórios; Tailwind v4 + shadcn/ui; aba Fontes (criar, editar, arquivar, excluir,
     histórico de taxa, aviso de sobreposição, estado vazio + "Criar exemplos")
4. **Janela principal** (480×640, oculta no início)
   - resumo (hoje, minuto/hora, acumulado até o pagamento, projeção, cotação)
   - abas Ajustes, Dias úteis, Preferências
5. **Widget** (≈320×150, sem bordas, transparente, sempre por cima, fora da barra de tarefas)
   - seletor de período, selo de estado, NumberFlow, linha das fontes ativas, tempo contado,
     ponto âmbar de mês não confirmado, clique abre a tela, arrastar, window-state
6. **Cotação** — comando Rust (AwesomeAPI + Frankfurter de reserva), agendamento, offline
7. **Bandeja e autostart** — menu (mostrar/ocultar widget, abrir, sair), plugin autostart
8. **Empacotamento** — ícones, .deb e AppImage, README; `npm test`, typecheck, lint, `tauri build`
