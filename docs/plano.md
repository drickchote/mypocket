# My Pocket — Plano do app

Dec 9, 2026 · @Marcos Adriano Pereira dos Santos

## Visão geral

O My Pocket mostra, em tempo real, quanto você está ganhando enquanto trabalha, independente de quando o pagamento cai. O valor sobe segundo a segundo num widget pequeno e sempre visível; um clique abre a tela de configuração.

O app resolve um descompasso: o trabalho 1 paga só no fim do mês e o trabalho 2 a cada 15 dias, mas o dinheiro é ganho a cada minuto trabalhado. Ver esse valor crescer serve de motivação e responde perguntas como "quanto vale meu minuto?" e "quanto ganhei hoje?".

O que o app faz, em resumo:

- Calcula o ganho do dia de cada trabalho a partir do horário de trabalho configurado e da hora atual.
- Para de contar ao atingir o máximo de horas do dia.
- Mostra quanto vale o seu minuto, hora, dia e mês, e quanto já está acumulado para o próximo pagamento.
- Aceita ajustes em dias específicos, mostra os valores em USD ou BRL e controla os dias úteis de cada mês.

## Premissas

O plano parte das premissas abaixo; as marcadas como "a confirmar" mudam números ou escopo se estiverem erradas.

| Tema | Premissa adotada | Situação |
| --- | --- | --- |
| Fontes de receita | Quantas forem necessárias, cadastradas pelo CRUD; cada uma com taxa, moeda, horário, data de início e ciclo de pagamento próprios. Os trabalhos 1 e 2 do documento são só exemplos | Confirmado |
| Trabalhos simultâneos | Sim: todo trabalho cujo horário inclui o momento atual conta junto; sobreposição de horários só gera um aviso no cadastro | Confirmado |
| Moeda | Cada trabalho tem a moeda da sua receita (USD ou BRL); a exibição em USD ou BRL usa a cotação da internet, buscada a cada 1 h, ou a última salva quando estiver offline | Confirmado |
| Plataforma | App de desktop multiplataforma (Linux, Windows, macOS), com o Ubuntu como alvo principal | Confirmado |
| Forma de contagem | Cálculo pelo horário de trabalho de cada trabalho e pela hora atual, no fuso local; nada é registrado nem fica contando em segundo plano | Confirmado |
| Dados | Tudo local no computador, sem conta nem servidor; só a cotação vem da internet | Proposta |

Exemplo de quanto vale cada unidade de tempo, com duas taxas usadas nos exemplos deste documento:

| Fonte de exemplo | Por hora | Por minuto | Por segundo | Dia de 8 h |
| --- | --- | --- | --- | --- |
| Trabalho 1 | USD 25,00 | USD 0,4167 | USD 0,00694 | USD 200,00 |
| Trabalho 2 | USD 17,50 | USD 0,2917 | USD 0,00486 | USD 140,00 |

## Regras de cálculo

O ganho é calculado, não contado: a cada atualização o app cruza o horário de trabalho de cada trabalho com a hora atual, no fuso local. Nada precisa ficar rodando; se você ligar o computador às 21h, o dia já aparece fechado.

```latex
\text{ganho}_{\text{trabalho}} = \text{taxa} \times \min\left( \text{janela de trabalho até agora},\ \text{máx. horas do dia} \right) + \text{ajustes}
```

Exemplo com o trabalho 1, janela única das 9h às 18h, máximo de 8 h e USD 25,00/h:

| Hora em que você olha | Tempo contado | Ganho do dia |
| --- | --- | --- |
| 08:00 | 0 h | USD 0,00 |
| 12:30 | 3 h 30 min | USD 87,50 |
| 17:00 | 8 h (bate o máximo) | USD 200,00 |
| 21:00, computador ligado agora | 8 h | USD 200,00 |

1. **Data de início**: cada trabalho tem uma data de início, que pode ficar no passado; o cálculo conta todos os dias desde ela até hoje. Uma data de fim opcional encerra um trabalho sem apagar o histórico.
2. **Janela de trabalho**: um ou mais intervalos por dia da semana (ex.: 9h–12h e 13h–18h); fora deles nada conta.
3. **Dias que contam**: os dias úteis do calendário de cada mês. Mês sem calendário confirmado usa o padrão do trabalho (ex.: segunda a sexta); o alerta aparece só para o mês atual, e meses passados podem ser corrigidos depois.
4. **Teto diário**: ao atingir o máximo de horas do dia, o trabalho para de contar, mesmo com a janela aberta. É isso que impede ganho inflado.
5. **Trabalhos ao mesmo tempo**: todos os trabalhos com janela aberta naquele momento contam juntos; o widget mostra a soma.
6. **Períodos do widget**: hoje (padrão), semana (segunda a domingo), mês e ano do calendário. Cada um soma os dias do período até agora, a partir da data de início de cada trabalho.
7. **Frequência de atualização**: muda só a exibição. Em "tempo real" o valor é redesenhado a cada segundo; em "a cada 15 min" salta para o valor exato, com a animação de subida entre o antigo e o novo.
8. **Dias passados**: mesma fórmula, com o fim do dia no lugar de "agora". Meses inteiros são calculados sem o app ter ficado aberto.
9. **Acumulado até o pagamento**: soma dos dias desde o último pagamento de cada trabalho (mês ou quinzena), com a data do próximo pagamento.
10. **Projeção do mês**: dias úteis × horas por dia (limitadas ao máximo) × taxa.
11. **Fuso horário**: sempre o fuso local do sistema; o dia vira à meia-noite local.

Insights exibidos na tela: valor do minuto, da hora e do dia; ganho de hoje; acumulado até o próximo pagamento; projeção do mês.

## Modo widget

O widget é uma janela pequena (cerca de 320 × 140 px), sem bordas, sempre por cima das outras e arrastável, no visual escuro com verde da referência do Lovable, mas sem gráfico.

&#91;embedded content: estados do widget · hoje, mês, fora do horário\]

No widget não há gráfico nem botões: só o valor do período escolhido no seletor, os trabalhos no horário e o valor do minuto.

Conteúdo, de cima para baixo:

- Ícone, seletor de período ("Hoje ▾") e o selo de estado: NO HORÁRIO (verde) quando algum trabalho está dentro da janela; META BATIDA ou FORA DO HORÁRIO (cinza) quando não.
- Valor grande do período escolhido (padrão: hoje), somando todos os trabalhos, na moeda de exibição (USD ou BRL), em verde, com a animação de dinheiro subindo (dígitos rolando como um odômetro).
- Uma linha pequena com os trabalhos contando agora, o valor do minuto somado e o tempo contado hoje (ex.: "Trabalho 1 · USD 0,42/min · 5 h 41 min").

**Seletor de período**: Hoje (padrão), Semana, Mês ou Ano. A escolha fica salva; ao trocar, o valor anima até o total do novo período e a linha pequena passa a mostrar o tempo contado nele.

Comportamento:

- **Clique no corpo**: abre a tela de configuração.
- **Alerta de dias úteis**: um ponto âmbar no canto quando o mês atual não foi confirmado.
- **Ícone na bandeja/barra de menus**: mostra ou esconde o widget e abre a tela.

## Modo tela

A tela abre do tamanho de um modal (cerca de 480 × 640 px), com um resumo no topo e quatro abas. O gráfico do dia, como o da referência, fica opcional no resumo.

**Resumo (topo)**: ganho de hoje, valor do minuto e da hora, acumulado até o próximo pagamento de cada trabalho e a cotação em uso, com a hora em que foi buscada.

| Aba | O que tem | Detalhes |
| --- | --- | --- |
| Trabalhos | CRUD: criar, editar, arquivar e excluir. Campos: nome, cor, moeda da receita (USD ou BRL), taxa por hora, data de início (pode ser no passado) e de fim opcional, ciclo e data de pagamento, horário de trabalho (dias da semana + um ou mais intervalos) e máximo de horas por dia | Sobreposição de horário com outro trabalho é permitida; só aparece um aviso ao salvar |
| Ajustes | Exceções ao horário: horas extras num dia (data, início e fim ou duração), "Preencher dia" para contar um dia fora do calendário como dia cheio, e remoção de horas num dia trabalhado pela metade | Lista do mês com editar e excluir; o máximo de horas continua valendo |
| Dias úteis | Calendário do mês por trabalho, pré-marcado pelos dias da semana do horário, para desmarcar feriados e folgas | Botão "Confirmar mês"; sem confirmação, alerta no widget e nesta aba |
| Preferências | Moeda de exibição (USD ou BRL), período padrão do widget, frequência de atualização do widget (tempo real, ou a cada X minutos, horas ou dias), intervalo da cotação (padrão 1 h), botão "Atualizar cotação", iniciar com o sistema e posição do widget | Sem internet, vale a última cotação salva, com a data dela à vista |

**Aviso de sobreposição**, mostrado ao salvar um trabalho: "Este horário coincide com Trabalho 1 em seg–sex, 9h–12h. Os dois serão contados ao mesmo tempo." Botões: Salvar assim mesmo · Voltar.

**Conversão de moeda**: quando a moeda da receita difere da moeda de exibição, o valor mostrado é o ganho × a cotação USD→BRL (ou a inversa). A cotação vem da AwesomeAPI (par USD-BRL, sem chave), com a Frankfurter como reserva, e fica salva para uso offline.

## Modelo de dados

Sete tabelas locais, sem tabela de sessões: o tempo trabalhado sai do horário, não de registros de início e fim. Dinheiro fica em centavos (inteiros); horários de trabalho ficam como hora de relógio (09:00), lida no fuso local; ajustes guardam data e hora completas.

| Tabela | Campos principais | Observação |
| --- | --- | --- |
| job | id, nome, cor, moeda (USD ou BRL), data\_inicio, data\_fim, ciclo\_pagamento, dia\_pagamento, max\_horas\_dia, arquivado\_em | O CRUD da aba Trabalhos |
| job\_rate | job\_id, taxa\_hora\_centavos, vigente\_desde | Histórico da taxa: um aumento não muda dias passados |
| job\_schedule | job\_id, dia\_semana, inicio, fim | Um ou mais intervalos por dia |
| adjustment | id, job\_id, data, tipo (extra, preencher\_dia, remover), inicio e fim ou minutos | Exceções ao horário |
| month\_calendar | job\_id, ano\_mes, dias\_uteis, confirmado\_em | confirmado\_em vazio = alerta |
| exchange\_rate | par (USD-BRL), valor, buscado\_em, fonte | A última linha é a cotação offline |
| settings | moeda\_exibicao, periodo\_widget (dia, semana, mes, ano), frequencia (modo, valor), intervalo\_cotacao\_min (60), iniciar\_com\_sistema, posicao\_widget | Uma linha só |

**Seed inicial**: na primeira abertura o app pode criar os dois trabalhos de exemplo abaixo. Eles são registros comuns, editáveis e removíveis na aba Trabalhos, onde novas fontes de receita são cadastradas.

| Trabalho | Moeda | Taxa | Ciclo | Horário e máximo |
| --- | --- | --- | --- | --- |
| Trabalho 1 | USD | 25,00/h | Mensal | seg–sex, 9h–18h, máx. 8 h (padrão a ajustar) |
| Trabalho 2 | USD | 17,50/h | Quinzenal | seg–sex, 9h–18h, máx. 8 h (padrão a ajustar) |

No seed, a data de início é o dia da instalação; troque pela data real para o cálculo retroativo.

## Plataforma e arquitetura

Recomendação: app de desktop em Tauri 2 com React e TypeScript. O mesmo código gera .deb e AppImage para o Ubuntu e instaladores para Windows e macOS; o widget é uma janela flutuante própria, e não um widget nativo do sistema.

Por que não widget nativo: o GNOME do Ubuntu não tem widgets de área de trabalho, e os do macOS e do Windows 11 atualizam em intervalos controlados pelo sistema, sem animação contínua. A janela própria garante a frequência escolhida e a animação do valor nos três sistemas.

| Opção | Vantagem | Desvantagem |
| --- | --- | --- |
| Tauri 2 + React (recomendada) | Instalador de poucos MB, pouca memória, Mac, Windows e Linux com o mesmo código | Partes nativas em Rust |
| Electron + React | Tudo em JavaScript, muita documentação | Cerca de 100 MB e mais memória para um app que fica aberto o dia todo |
| Nativo (SwiftUI ou WinUI) | Integração perfeita com o sistema | Um app por sistema operacional |

**No Ubuntu**: a sessão padrão é Wayland, e nela o GNOME não deixa um app se colocar sempre por cima nem escolher a própria posição. O caminho padrão é abrir o app pelo XWayland (GDK\_BACKEND=x11 no lançador), onde as duas coisas funcionam. A alternativa é ligar "Sempre no topo" pelo menu da janela (Alt+Espaço) a cada abertura. O ícone na bandeja usa AppIndicator, que o Ubuntu já traz ativo.

Peças do app:

- **Núcleo de cálculo** (TypeScript puro, sem interface): recebe trabalhos, horários, ajustes, calendário, cotação e a hora atual, e devolve ganho, acumulados e projeções. É uma função pura, com testes automáticos.
- **Relógio**: chama o núcleo na frequência escolhida e na virada do dia; não guarda estado.
- **Janela widget** e **janela tela**: duas janelas do mesmo app, sincronizadas pelo mesmo estado.
- **Armazenamento**: SQLite local.
- **Cotação USD↔BRL**: busca a cada 1 h (configurável) e pelo botão "Atualizar cotação"; sem internet, usa a última salva.
- **Ícone na bandeja**: mostrar ou esconder o widget, abrir a tela, sair.

&#91;embedded content: arquitetura · 7 peças em torno do núcleo\]

As janelas não calculam nada sozinhas: pedem os valores ao núcleo, que deriva tudo dos horários gravados no SQLite.

## Roadmap

O MVP entrega o CRUD de trabalhos e o widget com a soma do dia no Ubuntu; moeda e controle do mês vêm em seguida. Cada etapa termina com o app em uso no seu dia a dia.

**Etapa 1 — MVP: cálculo e widget**

- [ ] Núcleo de cálculo com testes (janela de trabalho, teto diário, virada do dia, fuso local)
- [ ] CRUD de trabalhos com data de início retroativa, horário, máximo de horas e aviso de sobreposição, mais o seed dos dois trabalhos
- [ ] Widget flutuante com seletor de período (hoje, semana, mês, ano) e animação de odômetro
- [ ] Tela com resumo e aba Trabalhos
- [ ] SQLite local e pacotes .deb e AppImage, com lançador via XWayland

**Etapa 2 — Moeda e controle do mês**

- [ ] Moeda de exibição USD ou BRL, cotação a cada 1 h, botão "Atualizar cotação" e cotação offline
- [ ] Frequência de atualização configurável
- [ ] Calendário de dias úteis com confirmação e alerta
- [ ] Ajustes: horas extras, "Preencher dia" e remoção de horas
- [ ] Acumulado até o próximo pagamento e projeção do mês

**Etapa 3 — Acabamento**

- [ ] Gráfico do dia na tela (opcional)
- [ ] Iniciar com o sistema e ícone na bandeja
- [ ] Instaladores para Windows e macOS

## Riscos e decisões em aberto

O maior risco no Ubuntu é o widget não ficar por cima das outras janelas. Como o ganho sai do horário e do teto diário, não há risco de contagem perdida ou inflada.

| Risco | Efeito | Mitigação |
| --- | --- | --- |
| Wayland impede "sempre por cima" | O widget some atrás das janelas | Lançar pelo XWayland; alternativa: "Sempre no topo" no menu da janela |
| Horário configurado diferente do trabalhado | Ganho diferente do real | Ajustes por dia |
| Sem internet ou API de cotação fora do ar | Valor convertido desatualizado | Última cotação salva, com a data à vista, e uma API reserva |
| Mudança de taxa | Histórico recalculado errado | Histórico de taxas com data de vigência |
| Sobreposição cadastrada por engano | Horas somadas em dobro | Aviso ao salvar; teto diário por trabalho |
| Animação pesada | Bateria e CPU num app aberto o dia todo | Animação em CSS, parada quando o widget está oculto |

Não há decisões em aberto no momento.
