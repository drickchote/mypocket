use tauri_plugin_sql::{Migration, MigrationKind};

/// Database path, relative to the app's config folder.
pub const DB_URL: &str = "sqlite:mypocket.db";

/// The plan's seven tables. Money in cents; schedules as clock time ("09:00").
///
/// The schema keeps its original Portuguese names and stored values; the TypeScript layer
/// (`src/db`) maps them to English. Never edit the SQL of an applied migration: sqlx stores a
/// checksum of it and refuses to open the database if it changes. Add a new migration instead.
pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "initial schema",
            sql: r#"
CREATE TABLE job (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  cor TEXT NOT NULL DEFAULT '#22c55e',
  moeda TEXT NOT NULL CHECK (moeda IN ('USD', 'BRL')),
  data_inicio TEXT NOT NULL,
  data_fim TEXT,
  ciclo_pagamento TEXT NOT NULL DEFAULT 'mensal' CHECK (ciclo_pagamento IN ('mensal', 'quinzenal')),
  dia_pagamento INTEGER NOT NULL DEFAULT 31,
  max_horas_dia REAL NOT NULL DEFAULT 8,
  arquivado_em TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE job_rate (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES job(id) ON DELETE CASCADE,
  taxa_hora_centavos INTEGER NOT NULL CHECK (taxa_hora_centavos >= 0),
  vigente_desde TEXT NOT NULL,
  UNIQUE (job_id, vigente_desde)
);

CREATE TABLE job_schedule (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES job(id) ON DELETE CASCADE,
  dia_semana INTEGER NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
  inicio TEXT NOT NULL,
  fim TEXT NOT NULL
);

CREATE TABLE adjustment (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES job(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('extra', 'preencher_dia', 'remover')),
  inicio TEXT,
  fim TEXT,
  minutos INTEGER,
  observacao TEXT
);
CREATE INDEX adjustment_job_data ON adjustment (job_id, data);

CREATE TABLE month_calendar (
  job_id INTEGER NOT NULL REFERENCES job(id) ON DELETE CASCADE,
  ano_mes TEXT NOT NULL,
  dias_uteis TEXT NOT NULL,
  confirmado_em TEXT,
  PRIMARY KEY (job_id, ano_mes)
);

CREATE TABLE exchange_rate (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  par TEXT NOT NULL DEFAULT 'USD-BRL',
  valor REAL NOT NULL,
  buscado_em TEXT NOT NULL,
  fonte TEXT NOT NULL
);

CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  moeda_exibicao TEXT NOT NULL DEFAULT 'USD',
  periodo_widget TEXT NOT NULL DEFAULT 'dia',
  frequencia_modo TEXT NOT NULL DEFAULT 'tempo_real',
  frequencia_valor INTEGER NOT NULL DEFAULT 15,
  intervalo_cotacao_min INTEGER NOT NULL DEFAULT 60,
  iniciar_com_sistema INTEGER NOT NULL DEFAULT 0,
  posicao_widget TEXT NOT NULL DEFAULT 'lembrar'
);
INSERT INTO settings (id) VALUES (1);
"#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "source counted in the total",
            // 1 = counted in the widget and summary totals; 0 = planned only (left out of the total).
            sql: "ALTER TABLE job ADD COLUMN ativo INTEGER NOT NULL DEFAULT 1;",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "interface language",
            // NULL = follow the system language. Existing installs (with sources) keep Portuguese,
            // the only language before this version; new installs start following the system.
            sql: "ALTER TABLE settings ADD COLUMN idioma TEXT;
UPDATE settings SET idioma = 'pt-BR' WHERE EXISTS (SELECT 1 FROM job);",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "monthly salary",
            // What `taxa_hora_centavos` pays for: an hour (every rate until now) or a month.
            sql: "ALTER TABLE job_rate ADD COLUMN unidade TEXT NOT NULL DEFAULT 'hora' CHECK (unidade IN ('hora', 'mes'));",
            kind: MigrationKind::Up,
        },
    ]
}
