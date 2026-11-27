import type { SQLiteDatabase } from 'expo-sqlite';

import { countBetween, listBetween } from './transactions';

type TestDb = Pick<SQLiteDatabase, 'runAsync' | 'getAllAsync' | 'getFirstAsync' | 'withTransactionAsync'>;

function createDb(): TestDb {
  return {
    runAsync: jest.fn(),
    getAllAsync: jest.fn().mockResolvedValue([]),
    getFirstAsync: jest.fn().mockResolvedValue({ n: 2 }),
    withTransactionAsync: jest.fn().mockResolvedValue(undefined),
  };
}

describe('transactions within a date range', () => {
  const from = '2026-05-01T00:00';
  const to = '2026-06-01T00:00';

  it('lists transactions from all SIMs when no SIM is selected', async () => {
    const db = createDb();

    await listBetween(db, from, to);

    expect(db.getAllAsync).toHaveBeenCalledWith(
      expect.stringContaining('WHERE occurred_at >= ? AND occurred_at < ?'),
      [from, to]
    );
  });

  it('counts transactions from all SIMs when no SIM is selected', async () => {
    const db = createDb();

    await expect(countBetween(db, from, to)).resolves.toBe(2);
    expect(db.getFirstAsync).toHaveBeenCalledWith(
      'SELECT COUNT(*) AS n FROM transactions WHERE occurred_at >= ? AND occurred_at < ?',
      [from, to]
    );
  });

  it('can count only a selected SIM', async () => {
    const db = createDb();

    await countBetween(db, from, to, 'sim-1');

    expect(db.getFirstAsync).toHaveBeenCalledWith(
      'SELECT COUNT(*) AS n FROM transactions WHERE occurred_at >= ? AND occurred_at < ? AND sim_key = ?',
      [from, to, 'sim-1']
    );
  });
});
