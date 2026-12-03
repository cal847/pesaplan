// frontend/src/lib/db/database.ts
import * as SQLite from 'expo-sqlite';

import { errorName, logger } from '@/lib/logging/logger';

import { migrate } from './migrations';

let opening: Promise<SQLite.SQLiteDatabase> | null = null;

/** One shared connection. The first call opens and migrates, and later calls reuse it. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!opening) {
    const startedAt = Date.now();
    logger.info('database.open.started');
    opening = (async () => {
      const db = await SQLite.openDatabaseAsync('pesabudge.db');
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      await migrate(db);
      const durationMs = Date.now() - startedAt;
      logger.info('database.open.completed', { durationMs });
      logger.slow('database.open', durationMs);
      return db;
    })().catch((error) => {
      opening = null; // so the next call retries instead of caching the failure
      logger.fatal('database.open.failed', { errorName: errorName(error) });
      throw error;
    });
  }
  return opening;
}