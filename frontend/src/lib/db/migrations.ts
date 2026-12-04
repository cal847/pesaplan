import type { SQLiteDatabase } from 'expo-sqlite';

import { errorName, logger } from '@/lib/logging/logger';

const MIGRATIONS: string[] = [
  //v1: transactions
  `
  CREATE TABLE transactions (
    id             TEXT PRIMARY KEY NOT NULL,
    code           TEXT UNIQUE,
    type           TEXT NOT NULL CHECK (type IN ('income', 'expense', 'savings')),
    amount_cents   INTEGER NOT NULL CHECK (amount_cents > 0),
    fee_cents      INTEGER NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
    merchant       TEXT,
    account_number TEXT,
    category_id    TEXT,
    occurred_at    TEXT NOT NULL CHECK (occurred_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]'),    
    source         TEXT NOT NULL CHECK (source IN ('sms', 'manual')),
    created_at     INTEGER NOT NULL
  );
  CREATE INDEX idx_transactions_occurred ON transactions (occurred_at DESC);
  CREATE INDEX idx_transactions_type_occurred ON transactions (type, occurred_at);
  `,

  // v2: budget
  `
  CREATE TABLE budget_sections (
    id         TEXT PRIMARY KEY NOT NULL,
    title      TEXT NOT NULL CHECK (length(trim(title)) > 0),
    position   INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX idx_budget_sections_title ON budget_sections (title COLLATE NOCASE);

  CREATE TABLE budget_items (
    id           TEXT PRIMARY KEY NOT NULL,
    section_id   TEXT NOT NULL REFERENCES budget_sections (id) ON DELETE CASCADE,
    name         TEXT NOT NULL CHECK (length(trim(name)) > 0),
    icon         TEXT NOT NULL,
    color        TEXT NOT NULL,
    amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
    position     INTEGER NOT NULL,
    created_at   INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX idx_budget_items_name ON budget_items (section_id, name COLLATE NOCASE);
  CREATE INDEX idx_budget_items_section ON budget_items (section_id, position);

  INSERT INTO budget_sections (id, title, position, created_at) VALUES
    (lower(hex(randomblob(16))), 'Income',                0, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    (lower(hex(randomblob(16))), 'Bills',        1, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    (lower(hex(randomblob(16))), 'Subscriptions',         2, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    (lower(hex(randomblob(16))), 'Savings & Investments', 3, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
    (lower(hex(randomblob(16))), 'Debt',                  4, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
  `,

  // v3: Seed default Category values with zero amounts; users can edit them
  `
  INSERT INTO budget_items (
    id, section_id, name, icon, color, amount_cents, position, created_at
  )
  VALUES
    -- Income
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Income'),
      'Salary', 'cash-outline', '#22c55e', 0, 0,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Income'),
      'Side Hustle', 'briefcase-outline', '#10b981', 0, 1,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),

    -- Bills
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Bills'),
      'Rent', 'home-outline', '#3b82f6', 0, 0,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Bills'),
      'Groceries', 'cart-outline', '#0ea5e9', 0, 1,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Bills'),
      'Transport', 'bus-outline', '#06b6d4', 0, 2,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Bills'),
      'Electricity', 'flash-outline', '#60a5fa', 0, 3,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),

    -- Subscriptions
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Subscriptions'),
      'Netflix', 'film-outline', '#9333ea', 0, 0,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Subscriptions'),
      'Spotify', 'musical-notes-outline', '#8b5cf6', 0, 1,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Subscriptions'),
      'Internet', 'wifi-outline', '#d946ef', 0, 2,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),

    -- Savings & Investments
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Savings & Investments'),
      'Emergency Fund', 'shield-checkmark-outline', '#10b981', 0, 0,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Savings & Investments'),
      'Investments', 'trending-up-outline', '#14b8a6', 0, 1,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Savings & Investments'),
      'Goal Savings', 'flag-outline', '#4ade80', 0, 2,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),

    -- Debt
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Debt'),
      'Credit Card', 'card-outline', '#fda4af', 0, 0,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Debt'),
      'Loan', 'document-text-outline', '#e6aeb5', 0, 1,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    ),
    (
      lower(hex(randomblob(16))),
      (SELECT id FROM budget_sections WHERE title = 'Debt'),
      'Mobile Loan', 'phone-portrait-outline', '#fecdd3', 0, 2,
      CAST(strftime('%s', 'now') AS INTEGER) * 1000
    );
  `,

  // v4: Add optional due date for subscriptions
  `
  ALTER TABLE budget_items
  ADD COLUMN due_date TEXT
  CHECK (
    due_date IS NULL OR (
      due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
      AND length(due_date) = 10
    )
  );
  `,

  //v5: Include SIM tagging to support dual sim phones.
  `
  ALTER TABLE transactions
  ADD COLUMN sim_key TEXT NOT NULL DEFAULT 'unknown';

  CREATE TABLE sims (
    sim_key TEXT PRIMARY KEY NOT NULL,
    slot INTERGER,
    label TEXT NOT NULL,
    last_seen INTEGER NOT NULL
  );
  `,

  //v6: Add unique constraint on code + sim_key to avoid duplicates when importing from multiple SIMs.
  `ALTER TABLE transactions RENAME TO transactions_old;

  CREATE TABLE transactions (
    id             TEXT PRIMARY KEY NOT NULL,
    code           TEXT,
    type           TEXT NOT NULL CHECK (type IN ('income', 'expense', 'savings')),
    amount_cents   INTEGER NOT NULL CHECK (amount_cents > 0),
    fee_cents      INTEGER NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
    merchant       TEXT,
    account_number TEXT,
    category_id    TEXT,
    occurred_at    TEXT NOT NULL CHECK (
      occurred_at GLOB
      '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]'
    ),
    source         TEXT NOT NULL CHECK (source IN ('sms', 'manual')),
    created_at     INTEGER NOT NULL,
    sim_key        TEXT NOT NULL DEFAULT 'unknown'
  );

  INSERT INTO transactions (
    id, code, type, amount_cents, fee_cents, merchant, account_number,
    category_id, occurred_at, source, created_at, sim_key
  )
  SELECT
    id, code, type, amount_cents, fee_cents, merchant, account_number,
    category_id, occurred_at, source, created_at, sim_key
  FROM transactions_old;

  DROP TABLE transactions_old;

  CREATE INDEX idx_transactions_occurred
    ON transactions (occurred_at DESC);
  CREATE INDEX idx_transactions_type_occurred
    ON transactions (type, occurred_at);
  CREATE UNIQUE INDEX idx_transactions_code_sim_key
    ON transactions (code, sim_key);
  `,
  //v7: Alter unique constraint from (code, sim_key) to (code, type) to prevent duplicate transactions on restore
  `
  DROP INDEX IF EXISTS id_transactions_code_sim_key;
  CREATE UNIQUE INDEX id_transactions_code_type ON transactions (code, type);
  `,

  // v8: Apply palette-based default colors to the original seeded budget items
  `
  UPDATE budget_items
  SET color = CASE name
    WHEN 'Salary' THEN '#22c55e'
    WHEN 'Side Hustle' THEN '#10b981'

    WHEN 'Rent' THEN '#3b82f6'
    WHEN 'Groceries' THEN '#0ea5e9'
    WHEN 'Transport' THEN '#06b6d4'
    WHEN 'Electricity' THEN '#60a5fa'

    WHEN 'Netflix' THEN '#9333ea'
    WHEN 'Spotify' THEN '#8b5cf6'
    WHEN 'Internet' THEN '#d946ef'

    WHEN 'Emergency Fund' THEN '#10b981'
    WHEN 'Investments' THEN '#14b8a6'
    WHEN 'Goal Savings' THEN '#4ade80'

    WHEN 'Credit Card' THEN '#fda4af'
    WHEN 'Loan' THEN '#a8a29e'
    WHEN 'Mobile Loan' THEN '#fecdd3'
  END
  WHERE name IN (
    'Salary', 'Side Hustle',
    'Rent', 'Groceries', 'Transport', 'Electricity',
    'Netflix', 'Spotify', 'Internet',
    'Emergency Fund', 'Investments', 'Goal Savings',
    'Credit Card', 'Loan', 'Mobile Loan'
  );
  `,

  // v9: user goals
  `
  CREATE TABLE goals (
    id           TEXT PRIMARY KEY NOT NULL,
    title        TEXT NOT NULL CHECK (length(trim(title)) > 0),
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    deadline     TEXT NOT NULL CHECK (
      deadline GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
      AND length(deadline) = 10
    ),
    priority     INTEGER NOT NULL DEFAULT 0 CHECK (priority IN (0, 1)),
    completed    INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
    created_at   INTEGER NOT NULL
  );
  CREATE INDEX idx_goals_active_priority ON goals (completed, priority DESC, created_at);
  `,

  // v10: Preserve the monthly due-day when a short month requires a date clamp
  `
  ALTER TABLE budget_items
  ADD COLUMN due_day INTEGER
  CHECK (due_day IS NULL OR due_day BETWEEN 1 AND 31);

  UPDATE budget_items
  SET due_day = CAST(substr(due_date, 9, 2) AS INTEGER)
  WHERE due_date IS NOT NULL;
  `,

  // v11: remove the old (code, sim_key) unique index that v7 failed to drop
  `DROP INDEX IF EXISTS idx_transactions_code_sim_key;`
];

export async function migrate(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current >= MIGRATIONS.length) {
    logger.debug('database.migrations.current', { schemaVersion: current });
    return;
  }

  // all steps and the version bump succeed together or not at all
  logger.info('database.migrations.started', {
    fromVersion: current,
    toVersion: MIGRATIONS.length,
  });
  try {
    await db.withTransactionAsync(async () => {
      for (let i = current; i < MIGRATIONS.length; i++) {
        logger.info('database.migration.started', { migrationVersion: i + 1 });
        await db.execAsync(MIGRATIONS[i]);
        logger.info('database.migration.completed', { migrationVersion: i + 1 });
      }
      await db.execAsync(`PRAGMA user_version = ${MIGRATIONS.length}`);
    });
  } catch (error) {
    logger.fatal('database.migrations.failed', {
      fromVersion: current,
      toVersion: MIGRATIONS.length,
      errorName: errorName(error),
    });
    throw error;
  }
  logger.info('database.migrations.completed', {
    fromVersion: current,
    toVersion: MIGRATIONS.length,
  });
}