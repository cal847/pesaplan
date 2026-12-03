/**
 * Contains functions for:
 *  1. Loading all budget sections and their rows
 *  2. Updating and deleting each budget card 
 */
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { ComponentProps } from 'react';

import { errorName, logger } from '@/lib/logging/logger';

type Db = Pick<SQLiteDatabase, 'runAsync' | 'getAllAsync' | 'getFirstAsync'>;
export type BudgetIcon = ComponentProps<typeof Ionicons>['name'];

export type BudgetItem = {
  id: string;
  icon: string;
  name: string;
  amountCents: number;
  backgroundColor: string;
  dueDate?: string | null;
  dueDay?: number | null;
};

export type BudgetItemInput = Omit<BudgetItem, 'id' | 'dueDay'>;
export type BudgetSection = {
  id: string;
  title: string;
  items: BudgetItem[];
  totalCents: number;
};

type ItemRow = BudgetItem & { sectionId: string };

function dueDayFor(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error('dueDate must be a valid YYYY-MM-DD date');
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  if (
    date.getUTCFullYear() !== Number(yearText) ||
    date.getUTCMonth() !== Number(monthText) - 1 ||
    date.getUTCDate() !== Number(dayText)
  ) {
    throw new Error('dueDate must be a valid YYYY-MM-DD date');
  }
  return Number(dayText);
}

// Loads all rows
export async function loadBudget(db: Db): Promise<BudgetSection[]> {
  const sections = await db.getAllAsync<{ id: string; title: string }>(
    'SELECT id, title FROM budget_sections ORDER BY position, created_at'
  );
  const rows = await db.getAllAsync<ItemRow>(
    `SELECT id, section_id AS sectionId, name, icon, color AS backgroundColor,
            amount_cents AS amountCents, due_date AS dueDate, due_day AS dueDay
     FROM budget_items ORDER BY position, created_at`
  );

  const grouped = new Map<string, BudgetItem[]>();
  for (const { sectionId, ...item } of rows) {
    const list = grouped.get(sectionId) ?? [];
    list.push(item);
    grouped.set(sectionId, list);
  }
  return sections.map((section) => {
    const items = grouped.get(section.id) ?? [];
    return {
      ...section,
      items,
      totalCents: items.reduce((total, item) => total + item.amountCents, 0),
    };
  });
}

// Asserts name and amount type
function assertValid(input: BudgetItemInput) {
  if (!input.name.trim()) throw new Error('An item needs a name');
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <  0) {
    throw new Error('amountCents must be a positive whole number of cents');
  }
  dueDayFor(input.dueDate);
}

// Prevents duplicate budget names
async function nameTaken(db: Db, sectionId: string, name: string, exceptId = '') {
  const row = await db.getFirstAsync<{ found: number }>(
    `SELECT 1 AS found FROM budget_items
     WHERE section_id = ? AND name = ? COLLATE NOCASE AND id <> ?`,
    [sectionId, name.trim(), exceptId]
  );
  return row !== null;
}

export async function addItem(
  db: Db,
  sectionId: string,
  input: BudgetItemInput
): Promise<'ok' | 'duplicate'> {
  assertValid(input);
  if (await nameTaken(db, sectionId, input.name)) return 'duplicate';

  try {
    await db.runAsync(
      `INSERT INTO budget_items
         (id, section_id, name, icon, color, amount_cents, position, created_at, due_date, due_day)
       VALUES (?, ?, ?, ?, ?, ?,
         (SELECT COALESCE(MAX(position), -1) + 1 FROM budget_items WHERE section_id = ?), ?, ?, ?)`,
      [
        Crypto.randomUUID(), sectionId, input.name.trim(), input.icon,
        input.backgroundColor, input.amountCents, sectionId, Date.now(), input.dueDate ?? null,
        dueDayFor(input.dueDate),
      ]
    );
  } catch (error) {
    logger.error('budget.item.add_failed', { errorName: errorName(error) });
    throw error;
  }
  logger.info('budget.item.added');
  return 'ok';
}

export async function updateItem(
  db: Db,
  id: string,
  input: BudgetItemInput
): Promise<'ok' | 'duplicate' | 'missing'> {
  assertValid(input);
  const row = await db.getFirstAsync<{
    sectionId: string;
    dueDate: string | null;
    dueDay: number | null;
  }>(
    'SELECT section_id AS sectionId, due_date AS dueDate, due_day AS dueDay FROM budget_items WHERE id = ?',
    [id]
  );
  if (!row) return 'missing';
  if (await nameTaken(db, row.sectionId, input.name, id)) return 'duplicate';
  const dueDate = input.dueDate ?? null;
  const dueDay =
    dueDate === row.dueDate ? row.dueDay ?? dueDayFor(row.dueDate) : dueDayFor(dueDate);

  try {
    await db.runAsync(
      'UPDATE budget_items SET name = ?, icon = ?, color = ?, amount_cents = ?, due_date = ?, due_day = ? WHERE id = ?',
      [input.name.trim(), input.icon, input.backgroundColor, input.amountCents, dueDate, dueDay, id]
    );
  } catch (error) {
    logger.error('budget.item.update_failed', { errorName: errorName(error) });
    throw error;
  }
  logger.info('budget.item.updated');
  return 'ok';
}

export async function deleteItem(db: Db, id: string): Promise<void> {
  try {
    await db.runAsync('DELETE FROM budget_items WHERE id = ?', [id]);
  } catch (error) {
    logger.error('budget.item.delete_failed', { errorName: errorName(error) });
    throw error;
  }
  logger.info('budget.item.deleted');
}

export async function renameSection(
  db: Db,
  id: string,
  title: string
): Promise<'ok' | 'duplicate'> {
  const clean = title.trim();
  if (!clean) throw new Error('A category needs a name');

  const clash = await db.getFirstAsync<{ found: number }>(
    'SELECT 1 AS found FROM budget_sections WHERE title = ? COLLATE NOCASE AND id <> ?',
    [clean, id]
  );
  if (clash) return 'duplicate';

  try {
    await db.runAsync('UPDATE budget_sections SET title = ? WHERE id = ?', [clean, id]);
  } catch (error) {
    logger.error('budget.section.rename_failed', { errorName: errorName(error) });
    throw error;
  }
  logger.info('budget.section.renamed');
  return 'ok';
}