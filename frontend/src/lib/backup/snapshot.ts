/** Fetches backup data from local SQLite */

import type { SQLiteDatabase } from 'expo-sqlite';

import { errorName, logger } from '@/lib/logging/logger';

import type { BackupData, BackupGoal, BackupItem, BackupSection, BackupTransaction } from './format';

type Db = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync' | 'runAsync' | 'withTransactionAsync' | 'prepareAsync'>;
type Tables = Pick<BackupData, 'transactions' | 'budgetSections' | 'budgetItems' | 'goals'>;

const PAGE = 2000;

// database version
export async function schemaVersion(db: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<number> {
  return (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
}

/** SIM tags are left out on purpose: they only mean something on the phone that made them. */
export async function readTables(db: Db, onProgress?: (fraction: number) => void): Promise<Tables> {
  const total = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transactions'))?.n ?? 0;

  const transactions: BackupTransaction[] = [];
  let createdAt = -1;
  let id = '';
  // keyset paging, so a row added while we read can't make us skip or repeat another
  for (;;) {
    const page = await db.getAllAsync<BackupTransaction>(
      `SELECT id, code, type, amount_cents AS amountCents, fee_cents AS feeCents, merchant,
              account_number AS accountNumber, category_id AS categoryId,
              occurred_at AS occurredAt, source, created_at AS createdAt
       FROM transactions
       WHERE created_at > ? OR (created_at = ? AND id > ?)
       ORDER BY created_at, id LIMIT ?`,
      [createdAt, createdAt, id, PAGE]
    );
    if (page.length === 0) break;
    transactions.push(...page);
    ({ createdAt, id } = page[page.length - 1]);
    onProgress?.(Math.min(1, transactions.length / Math.max(total, 1)));
    if (page.length < PAGE) break;
  }

  const budgetSections = await db.getAllAsync<BackupSection>(
    'SELECT id, title, position, created_at AS createdAt FROM budget_sections ORDER BY position, created_at'
  );
  const budgetItems = await db.getAllAsync<BackupItem>(
    `SELECT id, section_id AS sectionId, name, icon, color, amount_cents AS amountCents,
            position, created_at AS createdAt, due_date AS dueDate, due_day AS dueDay
     FROM budget_items ORDER BY section_id, position, created_at`
  );
  const goalRows = await db.getAllAsync<Omit<BackupGoal, 'priority' | 'completed'> & {
    priority: number;
    completed: number;
  }>(
    `SELECT id, title, amount_cents AS amountCents, deadline, priority, completed,
            created_at AS createdAt
     FROM goals ORDER BY created_at, id`
  );
  const goals: BackupGoal[] = goalRows.map((goal) => ({
    ...goal,
    priority: goal.priority === 1,
    completed: goal.completed === 1,
  }));
  return { transactions, budgetSections, budgetItems, goals };
}

/** Replaces everything in one database transaction: if anything fails, the old data is untouched. */
export async function writeTables(db: Db, data: Tables, onProgress?: (fraction: number) => void): Promise<void> {
  const totalOperations =
    5 +
    data.budgetSections.length +
    data.budgetItems.length +
    (data.goals?.length ?? 0) +
    data.transactions.length;
  let completedOperations = 0;
  let reportedProgress = 0;
  const reportProgress = (force = false) => {
    const fraction = completedOperations / totalOperations;
    if (force || fraction - reportedProgress >= 0.01 || completedOperations === totalOperations) {
      onProgress?.(fraction);
      reportedProgress = fraction;
    }
  };
  const advanceProgress = () => {
    completedOperations++;
    reportProgress();
  };

  const startedAt = Date.now();
  logger.info('restore.database_replace.started', {
    transactionCount: data.transactions.length,
    sectionCount: data.budgetSections.length,
    budgetItemCount: data.budgetItems.length,
    goalCount: data.goals?.length ?? 0,
  });
  try {
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM budget_items');
      advanceProgress();
      await db.runAsync('DELETE FROM budget_sections');
      advanceProgress();
      await db.runAsync('DELETE FROM goals');
      advanceProgress();
      await db.runAsync('DELETE FROM transactions');
      advanceProgress();
      await db.runAsync('DELETE FROM sims');
      advanceProgress();

      for (const section of data.budgetSections) {
        await db.runAsync(
          'INSERT INTO budget_sections (id, title, position, created_at) VALUES (?, ?, ?, ?)',
          [section.id, section.title, section.position, section.createdAt]
        );
        advanceProgress();
      }
      reportProgress(true);
      for (const item of data.budgetItems) {
        await db.runAsync(
          `INSERT INTO budget_items
             (id, section_id, name, icon, color, amount_cents, position, created_at, due_date, due_day)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            item.id, item.sectionId, item.name, item.icon, item.color, item.amountCents,
            item.position, item.createdAt, item.dueDate ?? null,
            item.dueDay ?? (item.dueDate ? Number(item.dueDate.slice(8, 10)) : null),
          ]
        );
        advanceProgress();
      }
      reportProgress(true);
      for (const goal of data.goals ?? []) {
        await db.runAsync(
          `INSERT INTO goals (id, title, amount_cents, deadline, priority, completed, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            goal.id, goal.title, goal.amountCents, goal.deadline, goal.priority ? 1 : 0,
            goal.completed ? 1 : 0, goal.createdAt,
          ]
        );
        advanceProgress();
      }
      reportProgress(true);

      const stmt = await db.prepareAsync(
        `INSERT INTO transactions
           (id, code, sim_key, type, amount_cents, fee_cents, merchant, account_number,
            category_id, occurred_at, source, created_at)
         VALUES ($id, $code, '', $type, $amount, $fee, $merchant, $account, $category, $at, $source, $created)`
      );
      try {
        for (const transaction of data.transactions) {
          const result = await stmt.executeAsync({
            $id: transaction.id,
            $code: transaction.code,
            $type: transaction.type,
            $amount: transaction.amountCents,
            $fee: transaction.feeCents,
            $merchant: transaction.merchant,
            $account: transaction.accountNumber,
            $category: transaction.categoryId,
            $at: transaction.occurredAt,
            $source: transaction.source,
            $created: transaction.createdAt,
          });
          await result.resetAsync();
          advanceProgress();
        }
      } finally {
        await stmt.finalizeAsync();
      }
      reportProgress(true);
    });
  } catch (error) {
    logger.error('restore.database_replace.failed', { errorName: errorName(error) });
    throw error;
  }
  const durationMs = Date.now() - startedAt;
  logger.info('restore.database_replace.completed', { durationMs });
  logger.slow('restore.database_replace', durationMs);
}