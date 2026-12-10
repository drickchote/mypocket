# Decisões

Decisões tomadas onde `docs/plano.md` não era explícito. Cada uma com o motivo.

## Cálculo

1. **Unidade interna**: o núcleo trabalha em minutos de relógio (com fração) e devolve segundos e
   centavos com fração. Taxas são guardadas em centavos inteiros por hora; o arredondamento para
   centavos só acontece na formatação. Assim o valor sobe suavemente segundo a segundo.
2. **Hora de relógio**: o "agora" é convertido em minutos do relógio local (`getHours()*60 + ...`),
   e os horários (09:00) também. Num dia de horário de verão o tempo contado segue o relógio.
3. **Intervalos que atravessam a meia-noite** não são aceitos (fim > início, fim máximo 24:00).
   Um turno 22h–06h é cadastrado como 22:00–24:00 num dia e 00:00–06:00 no outro.
4. **Intervalos sobrepostos dentro da mesma fonte** são unidos (não contam em dobro). Entre fontes
   diferentes contam juntos, como diz o plano.
5. **Ajustes** (o teto diário continua valendo para todos):
   - *Horas extras* com início–fim: o intervalo é unido à janela do dia (conta em tempo real, e conta
     mesmo em dia não útil). Com duração: os minutos contam inteiros assim que o dia começa.
   - *Preencher dia*: o dia vale como "dia cheio" = min(máx. horas, maior jornada diária do horário),
     contado inteiro desde o início do dia, mesmo fora do calendário.
   - *Remover horas* com início–fim: o intervalo é retirado da janela. Com duração: reduz a meta do
     dia (`min(teto, jornada) − minutos`), de modo que o dia para de contar mais cedo.
6. **Calendário do mês**: os dias marcados só valem depois de "Confirmar mês". Sem confirmação, valem
   os dias da semana do horário (inclusive para meses passados). Editar um mês já confirmado o mantém
   confirmado. Só os dias da semana com horário podem ser marcados; para trabalhar num dia sem horário
   usa-se o ajuste "Preencher dia" ou "Horas extras".
7. **Histórico de taxa**: para cada dia vale a taxa com maior `vigente_desde` ≤ dia. Dias anteriores
   à primeira vigência usam a primeira taxa. Ao mudar a taxa no formulário, escolhe-se "vigente desde"
   (padrão: hoje); taxas registradas depois dessa data são substituídas pela nova.
8. **Data de fim** é inclusiva. **Fontes arquivadas** saem de todos os cálculos e do widget até serem
   desarquivadas (o histórico fica no banco).
9. **Ciclo de pagamento**: *mensal* paga no `dia_pagamento` (limitado ao último dia do mês);
   *quinzenal* paga no `dia_pagamento` (1–15) e 15 dias depois; com dia 15, a segunda data é o
   último dia do mês. O **acumulado** soma do dia seguinte ao último pagamento (estritamente antes de
   hoje) até agora; no próprio dia do pagamento, "próximo pagamento" é hoje.
10. **Projeção do mês**: soma, para cada dia do mês corrente, o valor do dia completo (dias úteis,
    ajustes e teto aplicados) × taxa vigente.
11. **Tempo contado no período**: soma do tempo de cada fonte (duas fontes simultâneas por 1 h = 2 h),
    porque é o tempo faturado.
12. **Selo do widget**: NO HORÁRIO se alguma fonte está contando agora; senão META BATIDA se alguma
    fonte atingiu a meta do dia hoje; senão FORA DO HORÁRIO.
13. **Sem cotação salva**: valores em moeda diferente da de exibição ficam de fora da soma e a tela
    avisa "sem cotação" — não inventamos uma taxa.

## Interface

14. A UI diz "fonte de receita" (aba **Fontes**) em vez de "Trabalhos", seguindo o pedido de que
    qualquer fonte pode ser cadastrada.
15. **Horário no formulário**: dias da semana + um ou mais intervalos aplicados a todos os dias
    marcados (o banco aceita horários diferentes por dia, mas o formulário não expõe isso).
16. **Seed**: não é automático; o estado vazio oferece "Criar exemplos" (Trabalho 1 e 2 do plano,
    início = hoje).
17. **Moeda** formatada com símbolo pt-BR (US$ 25,00 / R$ 25,00).
18. **Datas e horas**: campos de texto com máscara `dd/mm/aaaa` e `HH:MM` (24 h). Os inputs nativos do
    WebKitGTK seguem o locale do sistema (num Ubuntu em inglês aparecem mm/dd e AM/PM) e mostram uma
    data mesmo quando vazios.
19. **Frequência de atualização** vale só para o widget; a janela principal atualiza a cada segundo.
    O relógio também dispara na virada do dia e para quando a janela está oculta.

## Plataforma e empacotamento

20. **Tamanho do widget no Linux**: a GtkWindow tem altura natural de 200 px e ignora os 150 px da
    configuração; o tamanho é imposto via GTK no `setup` (`set_size_request`/`resize`). O
    "sempre por cima" é reaplicado 800 ms depois de a janela aparecer.
21. **Primeira posição do widget**: canto superior direito do monitor principal; depois disso vale a
    posição salva pelo tauri-plugin-window-state (que guarda só posição e tamanho, nunca a
    visibilidade, para a tela principal sempre começar oculta). A posição também é salva logo após
    cada arraste. A preferência "Posição do widget" com um canto fixo move o widget para lá a cada
    abertura.
22. **Fechar = ocultar**: fechar qualquer janela só a esconde; sair é pela bandeja. No Linux o clique
    no ícone da bandeja sempre abre o menu (AppIndicator); nos outros sistemas o clique esquerdo abre a tela.
23. **Instância única** (tauri-plugin-single-instance): abrir o app de novo mostra a tela da instância
    já aberta, evitando dois widgets quando o autostart e o menu de aplicativos disputam.
24. **Cotação**: comando Rust `fetch_usd_brl` com reqwest (rustls), tentando AwesomeAPI e depois a
    Frankfurter (dois endereços). O agendamento roda na janela principal (que existe oculta o tempo
    todo), verifica a cada minuto se passou o intervalo e, após uma falha, espera 5 min.
25. **Escritas sem transação**: o plugin SQL usa um pool de conexões, então `BEGIN/COMMIT` em
    chamadas separadas não é confiável. As gravações são sequenciais e pequenas.
26. **Pacotes Linux**: `targets` = `deb` e `appimage`. Instaladores de Windows/macOS ficam para a
    Etapa 3 do roadmap (o código não depende de Linux, exceto o ajuste de GTK em `#[cfg]`).
27. **Ferramentas de depuração** (só em builds de depuração): `MYPOCKET_SHOW_MAIN=1` abre a tela ao
    iniciar e `MYPOCKET_EVAL_DIR=<pasta>` executa arquivos `<janela>-*.js` na janela correspondente,
    usado para testar a interface sem mouse. O comando `debug_log` não faz nada em release.

## Depois da primeira versão

28. **Fonte ativa no total** (coluna `job.ativo`, migração 2, padrão 1): o checkbox no card da aba Fontes
    liga/desliga a fonte na soma do widget e do resumo, no tempo contado, no selo de estado, no alerta
    de mês não confirmado e no aviso de sobreposição. O cálculo por dia não muda, então a aba Dias úteis
    continua mostrando a projeção de uma fonte desligada: serve para planejar receitas novas. Fontes
    arquivadas não têm checkbox (já ficam fora de tudo).
29. **Migrações só para frente**: o tauri-plugin-sql (sqlx) recusa um banco com migração que o binário
    não conhece. Depois de abrir o banco com uma versão nova, a versão antiga do app não o abre mais.
30. **Linha de total no resumo**: com 2 fontes ou mais na tabela do resumo, aparece uma linha "Total"
    com a soma de cada coluna na moeda de exibição (`sumInsights`). Sem cotação, fontes em outra moeda
    ficam de fora da soma, como no widget.
