import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { errorName, logger } from '@/lib/logging/logger';
import type { ParsedTransaction, TransactionType } from '@/lib/sms/types';
import { checkBudgetThresholds } from '@/lib/notifications/budget-alerts';
import { toLocalStamp } from '../time';

// Only the methods used here, so tests can pass a stand-in
type Db = Pick<SQLiteDatabase, 'runAsync' | 'getAllAsync' | 'getFirstAsync' | 'withTransactionAsync'>;

export type StoredTransaction = {
  id: string;
  code: string | null;
  type: TransactionType;
  amountCents: number;
  feeCents: number;
  merchant: string | null;
  accountNumber: string | null;
  categoryId: string | null;
  occurredAt: string;
  source: 'sms' | 'manual';
  createdAt: number;
  simKey: string; // '' when the SIM isn't known
};

export type Totals = {
  incomeCents: number;
  expenseCents: number;
  savingsCents: number
};

export type TopMerchant = {
  name: string;
  amountCents: number;
};

export type AnalyticsTotals = Totals & {
  transactionCount: number;
  highestExpenseCents: number;
  highestSender: TopMerchant | null;
  highestReceiver: TopMerchant | null;
  smallCostsCents: number;
  incomeGrowthPercent: number | null;
  expenseGrowthPercent: number | null;
};

export function normalizedMerchant(merchant: string | null | undefined): string | null {
  const normalized = merchant?.trim().replace(/\s+/g, ' ').toLowerCase();
  
  if (!normalized) return null;
  
  return normalized
    .split(' ')
    .map((name) => name.charAt(0).toUpperCase() + name.slice(1))
    .join(' ');
}

// snake_case in the database, camelCase in the app
const COLUMNS = `id, code, type, amount_cents AS amountCents, fee_cents AS feeCents,
  merchant, account_number AS accountNumber, category_id AS categoryId,
  occurred_at AS occurredAt, source, created_at AS createdAt, sim_key AS simKey`;

// ON CONFLICT(code) only skips a repeated M-Pesa code. "INSERT OR IGNORE" would
// also silently swallow bad data (a zero amount), and report it as a duplicate.
const INSERT = `
  INSERT INTO transactions
    (id, code, type, amount_cents, fee_cents, merchant, account_number,
     category_id, occurred_at, source, created_at, sim_key)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(code, type) DO NOTHING`;

type NewTransaction = Omit<StoredTransaction, 'id' | 'createdAt'>;


/** Returns the new id, or null when the code already exists. */
async function insert(db: Db, tx: NewTransaction): Promise<string | null> {
  // Sending money to your alternate number is recorded and not marked as a duplicate
  if (tx.code){
    // Checks whether the transaction exists in the db then assigns the sim_key if it does.
    const existing = await db.getFirstAsync<{ id: string; simKey: string}>(
      'SELECT id, sim_key AS simKey FROM transactions WHERE code = ? AND type = ? LIMIT 1',
      [tx.code, tx.type]
    );
    if (existing) {
      // it now arrives with a known SIM, so tag the stored copy with it
      if (tx.simKey && existing.simKey !== tx.simKey) {
        await db.runAsync('UPDATE transactions SET sim_key = ? WHERE id = ?', [tx.simKey, existing.id]);
      }
      return null;
    }
  }
  const id = Crypto.randomUUID();

  const merchant = normalizedMerchant(tx.merchant);

  const result = await db.runAsync(INSERT, [
    id, tx.code, tx.type, tx.amountCents, tx.feeCents, merchant,
    tx.accountNumber, tx.categoryId, tx.occurredAt, tx.source, Date.now(), tx.simKey
  ]);
  return result.changes === 1 ? id : null;
}

export async function saveParsed(db: Db, parsed: ParsedTransaction): Promise<'saved' | 'duplicate'> {
  const id = await insert(db, {
    code: parsed.code,
    simKey: parsed.simKey ?? 'unknown',
    type: parsed.type,
    amountCents: parsed.amountCents,
    feeCents: parsed.feeCents,
    merchant: parsed.merchant,
    accountNumber: parsed.accountNumber,
    categoryId: null,
    occurredAt: parsed.occurredAt,
    source: 'sms',
  });
  return id ? 'saved' : 'duplicate';
}

/** One transaction for the whole batch, which is far faster than separate writes. */
export async function saveParsedMany(db: Db, items: ParsedTransaction[]) {
  const startedAt = Date.now();
  let saved = 0;
  let duplicates = 0;
  try {
    await db.withTransactionAsync(async () => {
      for (const item of items) {
        if ((await saveParsed(db, item)) === 'saved') saved++;
        else duplicates++;
      }
    });
  } catch (error) {
    logger.error('transaction.import.write_failed', {
      totalCount: items.length,
      errorName: errorName(error),
    });
    throw error;
  }
  logger.info('transaction.import.write_completed', {
    totalCount: items.length,
    savedCount: saved,
    duplicateCount: duplicates,
    durationMs: Date.now() - startedAt,
  });
  logger.slow('transaction.import.write', Date.now() - startedAt);
  if (saved > 0) {
    try {
      await checkBudgetThresholds(db);
    } catch (error) {
      logger.error('transaction.import.alert_check_failed', { errorName: errorName(error) });
    }
  }
  return { saved, duplicates };
}

export type ManualInput = {
  type: TransactionType;
  amountCents: number;
  merchant?: string | null;
  categoryId?: string | null;
  occurredAt?: string;
  simKey?: string;
};

export async function addManual(db: Db, input: ManualInput): Promise<string> {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error('amountCents must be a positive whole number of cents');
  }
  const startedAt = Date.now();
  let id: string | null;
  try {
    id = await insert(db, {
      code: null,
      type: input.type,
      amountCents: input.amountCents,
      feeCents: 0,
      merchant: input.merchant?.trim() || null,
      accountNumber: null,
      categoryId: input.categoryId ?? null,
      occurredAt: input.occurredAt ?? toLocalStamp(Date()),
      source: 'manual',
      simKey: input.simKey ?? 'unknown',
    });
    const durationMs = Date.now() - startedAt;
    logger.info('transaction.manual.created', { operation: input.type, durationMs });
    logger.slow('transaction.manual.write', durationMs);
  } catch (error) {
    logger.error('transaction.manual.write_failed', {
      operation: input.type,
      errorName: errorName(error),
    });
    throw error;
  }
  try {
    await checkBudgetThresholds(db);
  } catch (error) {
    logger.error('transaction.manual.alert_check_failed', { errorName: errorName(error) });
  }
  return id!; // a null code can never conflict, so this always inserts
}

export function listTransactions(
  db: Db,
  {
    limit = 20,
    offset = 0,
    type,
    simKey,
    from,
    to,
    search,
  }: {
    limit?: number;
    offset?: number;
    type?: TransactionType;
    simKey?: string | null;
    from?: string;
    to?: string;
    search?: string;
  } = {}
) {
  const filters: string[] = [];
  const params: (string | number)[] = [];

  if (type) {
    filters.push('type = ?');
    params.push(type);
  }
  if (simKey != null) {
    filters.push('sim_key = ?');
    params.push(simKey);
  }
  if (from !== undefined) {
    filters.push('occurred_at >= ?');
    params.push(from);
  }
  if (to !== undefined) {
    filters.push('occurred_at < ?');
    params.push(to);
  }
  const searchTerm = search?.trim();

  if (searchTerm) {
    const cleanSearch = searchTerm.replace(/,/g, '');
    const isNumeric = /^\d+(\.\d+)?$/.test(cleanSearch);

    let dbSearchTerm = searchTerm;

    if (isNumeric) {
      const amountInKsh = parseFloat(cleanSearch);

      if (!isNaN(amountInKsh)) {
        const amountCents = Math.round(amountInKsh * 100);

        filters.push("amount_cents = ?");
        params.push(amountCents);
      }
    }  else {
      const like = `%${searchTerm}%`;

      filters.push(`(
        COALESCE(merchant, '') LIKE ? OR
        COALESCE(code, '') LIKE ?
      )`);

      params.push(like, like);
    }
  }

  return db.getAllAsync<StoredTransaction>(
    // If 'type' exists, use WHERE type=? AND sim_key=?
    // If 'type' is missing, use WHERE sim_key=?
    `SELECT ${COLUMNS} FROM transactions
     ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
     ORDER BY occurred_at DESC, created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
}

/** Totals. Expense amounts already include the M-Pesa fee. */
export async function totalsBetween(db: Db, from: string, to: string, simKey: string | null = null): Promise<Totals> {
  const filters: string[] = ['occurred_at >= ?', 'occurred_at < ?'];
  const params: (string | number)[] = [from, to];

  if (simKey !== null) {
    filters.push('sim_key = ?');
    params.push(simKey);
  }
  const row = await db.getFirstAsync<Totals>(
    `SELECT
       COALESCE(SUM(CASE WHEN type = 'income'  THEN amount_cents END), 0) AS incomeCents,
       COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents END), 0) AS expenseCents,
       COALESCE(SUM(CASE WHEN type = 'savings' THEN amount_cents END), 0) AS savingsCents
     FROM transactions
     WHERE ${filters.join(' AND ')}`,
    params
  );
  return row ?? { incomeCents: 0, expenseCents: 0, savingsCents: 0 };
}

// Lists transactions between a given range
export function listBetween(db: Db, from: string, to: string, simKey: string | null = null) {
  const filters: string[] = ['occurred_at >= ?', 'occurred_at < ?']
  const params: (string | number)[] = [from, to]

  if (simKey != null) {
    filters.push('sim_key = ?');
    params.push(simKey);
  }

  return db.getAllAsync<StoredTransaction>(
    `SELECT ${COLUMNS} FROM transactions
     WHERE ${filters.join( ' AND ' )}
     ORDER BY occurred_at ASC, created_at ASC`,
    params
  );
}

// Counts transactions between a given range
export async function countBetween(
  db: Db,
  from: string,
  to: string,
  simKey: string | null = null
): Promise<number> {
  const filters = ['occurred_at >= ?', 'occurred_at < ?'];
  const params: (string | number)[] = [from, to];
  if (simKey !== null) {
    filters.push('sim_key = ?');
    params.push(simKey);
  }
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM transactions WHERE ${filters.join(' AND ')}`,
    params
  );
  return row?.n ?? 0;
}

export type DailyTotals = { day: string; incomeCents: number; expenseCents: number };

// Calculates income and expense per day.
export function dailyTotalsBetween(db: Db, from: string, to: string, simKey: string | null) {
  const filters: string[] = ['occurred_at >= ?', 'occurred_at < ?'];
  const params: (string | number)[] = [from, to];
  if (simKey !== null) {
    filters.push('sim_key = ?');
    params.push(simKey);
  }

  return db.getAllAsync<DailyTotals>(
    `SELECT substr(occurred_at, 1, 10) AS day,
       COALESCE(SUM(CASE WHEN type = 'income'  THEN amount_cents END), 0) AS incomeCents,
       COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents END), 0) AS expenseCents
     FROM transactions
     WHERE ${filters.join(' AND ')}
     GROUP BY day
     ORDER BY day`,
    params
  );
}

type AnalyticsTotalsRow = {
  incomeCents: number;
  expenseCents: number;
  savingsCents: number;
  transactionCount: number;
  highestExpenseCents: number;
  highestSenderName: string | null;
  highestSenderAmountCents: number | null;
  highestReceiverName: string | null;
  highestReceiverAmountCents: number | null;
  smallCostsCents: number;
};

export async function analyticsTotalsBetween(
  db: Db,
  from: string,
  to: string,
  simKey: string | null = null
): Promise<AnalyticsTotals> {
  const filters = ['occurred_at >= ?', 'occurred_at < ?'];
  const params: (string | number)[] = [from, to];

  if (simKey !== null) {
    filters.push('sim_key = ?');
    params.push(simKey);
  }

  const row = await db.getFirstAsync<AnalyticsTotalsRow>(
    `WITH filtered AS (
       SELECT type, amount_cents, merchant
       FROM transactions
       WHERE ${filters.join(' AND ')}
     ),
     summary AS (
       SELECT
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0)
           AS incomeCents,
         COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0)
           AS expenseCents,
         COALESCE(SUM(CASE WHEN type = 'savings' THEN amount_cents ELSE 0 END), 0)
           AS savingsCents,
         COUNT(*) AS transactionCount,
         COALESCE(MAX(CASE WHEN type = 'expense' THEN amount_cents END), 0)
           AS highestExpenseCents,
         COALESCE(SUM(CASE
           WHEN type = 'expense' AND amount_cents < 10000 THEN amount_cents
           ELSE 0
         END), 0) AS smallCostsCents
       FROM filtered
     ),
     sender_totals AS (
       SELECT
         MIN(TRIM(merchant)) AS name,
         SUM(amount_cents) AS amountCents
       FROM filtered
       WHERE type = 'income'
         AND merchant IS NOT NULL
         AND TRIM(merchant) <> ''
       GROUP BY LOWER(TRIM(merchant))
     ),
     receiver_totals AS (
       SELECT
         MIN(TRIM(merchant)) AS name,
         SUM(amount_cents) AS amountCents
       FROM filtered
       WHERE type = 'expense'
         AND merchant IS NOT NULL
         AND TRIM(merchant) <> ''
       GROUP BY LOWER(TRIM(merchant))
     ),
     top_sender AS (
       SELECT name, amountCents
       FROM sender_totals
       ORDER BY amountCents DESC, name ASC
       LIMIT 1
     ),
     top_receiver AS (
       SELECT name, amountCents
       FROM receiver_totals
       ORDER BY amountCents DESC, name ASC
       LIMIT 1
     )
     SELECT
       summary.*,
       top_sender.name AS highestSenderName,
       top_sender.amountCents AS highestSenderAmountCents,
       top_receiver.name AS highestReceiverName,
       top_receiver.amountCents AS highestReceiverAmountCents
     FROM summary
     LEFT JOIN top_sender ON 1 = 1
     LEFT JOIN top_receiver ON 1 = 1`,
    params
  );

  return {
    incomeCents: row?.incomeCents ?? 0,
    expenseCents: row?.expenseCents ?? 0,
    savingsCents: row?.savingsCents ?? 0,
    transactionCount: row?.transactionCount ?? 0,
    highestExpenseCents: row?.highestExpenseCents ?? 0,
    highestSender:
      row?.highestSenderName != null &&
      row.highestSenderAmountCents != null
        ? {
            name: row.highestSenderName,
            amountCents: row.highestSenderAmountCents,
          }
        : null,
    highestReceiver:
      row?.highestReceiverName != null &&
      row.highestReceiverAmountCents != null
        ? {
            name: row.highestReceiverName,
            amountCents: row.highestReceiverAmountCents,
          }
        : null,
    smallCostsCents: row?.smallCostsCents ?? 0,
    incomeGrowthPercent: null,
    expenseGrowthPercent: null,
  };
}