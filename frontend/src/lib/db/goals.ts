import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { errorName, logger } from '@/lib/logging/logger';

type Db = Pick<SQLiteDatabase, 'runAsync' | 'getAllAsync'>;

export type Goal = {
  id: string;
  title: string;
  amountCents: number;
  deadline: string;
  priority: boolean;
  createdAt: number;
};

export type NewGoal = Omit<Goal, 'id' | 'createdAt'>;

export async function loadGoals(db: Db): Promise<Goal[]> {
  const rows = await db.getAllAsync<Omit<Goal, 'priority'> & { priority: number }>(
    `SELECT id, title, amount_cents AS amountCents, deadline,
            priority, created_at AS createdAt
     FROM goals WHERE completed = 0
     ORDER BY priority DESC, created_at DESC`
  );
  return rows.map((goal) => ({ ...goal, priority: goal.priority === 1 }));
}

export async function addGoal(db: Db, goal: NewGoal): Promise<void> {
  const title = goal.title.trim();
  if (!title) throw new Error('A goal needs a title');
  if (!Number.isSafeInteger(goal.amountCents) || goal.amountCents <= 0) {
    throw new Error('A goal amount must be a positive whole number of cents');
  }
  if (!isValidGoalDeadline(goal.deadline)) {
    throw new Error('A goal deadline must be a valid date today or later');
  }

  try {
    await db.runAsync(
      `INSERT INTO goals (id, title, amount_cents, deadline, priority, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [Crypto.randomUUID(), title, goal.amountCents, goal.deadline, goal.priority ? 1 : 0, Date.now()]
    );
  } catch (error) {
    logger.error('goal.create_failed', { errorName: errorName(error) });
    throw error;
  }
  logger.info('goal.created');
}

export async function completeGoal(db: Db, id: string): Promise<void> {
  try {
    const result = await db.runAsync(
      'UPDATE goals SET completed = 1 WHERE id = ? AND completed = 0',
      [id]
    );
    if (result.changes !== 1) throw new Error('The goal no longer exists');
  } catch (error) {
    logger.error('goal.complete_failed', { errorName: errorName(error) });
    throw error;
  }
  logger.info('goal.completed');
}

export function isValidGoalDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    year >= 1000 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isValidGoalDeadline(value: string, today = new Date()): boolean {
  if (!isValidGoalDate(value)) return false;
  const earliest = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');
  return value >= earliest;
}

export function formatGoalCountdown(deadline: string, now = new Date()): string {
  const [year, month, day] = deadline.split('-').map(Number);
  const due = Date.UTC(year, month - 1, day);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((due - today) / 86_400_000);

  if (days === 0) return 'Due today';
  if (days < 0) {
    const overdue = Math.abs(days);
    return `${overdue} day${overdue === 1 ? '' : 's'} overdue`;
  }
  return `Due in ${days} day${days === 1 ? '' : 's'}`;
}
