jest.mock('expo-crypto', () => {
  const nodeCrypto = require('crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: async (_a: string, data: string) =>
      nodeCrypto.createHash('sha256').update(data).digest('hex'),
  };
});

import { BackupData, FORMAT_VERSION, parseBackup, serializeBackup } from './format';
const tx = (over: object = {}) => ({
  id: 't1', code: 'UEEMG49UN7', type: 'expense', amountCents: 3000, feeCents: 0, merchant: 'SHOP',
  accountNumber: null, categoryId: null, occurredAt: '2026-05-14T09:33', source: 'sms', createdAt: 1, ...over,
});
const data = (over: object = {}): BackupData =>
  ({
    transactions: [tx()],
    budgetSections: [{ id: 's1', title: 'Income', position: 0, createdAt: 1 }],
    budgetItems: [{
      id: 'i1', sectionId: 's1', name: 'Salary', icon: 'briefcase-outline',
      color: '#B8EBC5', amountCents: 100000, position: 0, createdAt: 1, dueDate: null,
    }],
    goals: [{
      id: 'g1', title: 'Travel', amountCents: 100000, deadline: '2026-12-01',
      priority: true, completed: false, createdAt: 1,
    }],
    settings: {
      themePreference: 'dark', spendingLimitCents: 3000000, spendingPeriod: 'Monthly',
      spendingAlertPeriod: null,
    },
    ...over,
  }) as BackupData;

const SCHEMA = 3;

it('round-trips a backup', async () => {
  const result = await parseBackup(await serializeBackup(data(), SCHEMA), SCHEMA);
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.file.data).toEqual(data());
});

it('accepts backups created before goals were added', async () => {
  const oldData = data();
  delete (oldData as Partial<BackupData>).goals;
  const result = await parseBackup(await serializeBackup(oldData, SCHEMA), SCHEMA);
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.file.data.goals).toEqual([]);
});

it('accepts older backups without optional alert periods or due dates', async () => {
  const oldData = data();
  delete (oldData.settings as Partial<BackupData['settings']>).spendingAlertPeriod;
  delete (oldData.budgetItems[0] as Partial<BackupData['budgetItems'][number]>).dueDate;
  const result = await parseBackup(await serializeBackup(oldData, SCHEMA), SCHEMA);
  expect(result.ok).toBe(true);
});

it('detects a file changed after it was written', async () => {
  const text = (await serializeBackup(data(), SCHEMA)).replace('"amountCents":3000', '"amountCents":9999');
  expect(await parseBackup(text, SCHEMA)).toEqual({ ok: false, reason: 'corrupt' });
});

it('rejects files that are not PesaBudge backups', async () => {
  expect(await parseBackup('nope', SCHEMA)).toEqual({ ok: false, reason: 'not_json' });
  expect(await parseBackup('{"app":"other"}', SCHEMA)).toEqual({ ok: false, reason: 'wrong_app' });
});

it('rejects backups from a newer app', async () => {
  const text = await serializeBackup(data(), SCHEMA + 1);
  expect(await parseBackup(text, SCHEMA)).toEqual({ ok: false, reason: 'too_new' });
  const future = JSON.stringify({ ...JSON.parse(await serializeBackup(data(), SCHEMA)), formatVersion: FORMAT_VERSION + 1 });
  expect(await parseBackup(future, SCHEMA)).toEqual({ ok: false, reason: 'too_new' });
});

describe('invalid contents with a correct checksum', () => {
  it.each([
    ['a zero amount', data({ transactions: [tx({ amountCents: 0 })] })],
    ['a badly formatted date', data({ transactions: [tx({ occurredAt: '14/05/2026' })] })],
    ['an invalid goal deadline', data({ goals: [{
      id: 'g1', title: 'Travel', amountCents: 100, deadline: '2026-02-31',
      priority: false, completed: false, createdAt: 1,
    }] })],
    ['an invalid budget due date', data({
      budgetItems: [{ ...data().budgetItems[0], dueDate: '2026-02-31' }],
    })],
    ['the same message twice', data({ transactions: [tx(), tx({ id: 't2' })] })],
    ['an item in a missing category', data({ budgetItems: [{ id: 'i1', sectionId: 'nope', name: 'x', icon: 'a', color: 'b', amountCents: 1, position: 0, createdAt: 1 }] })],
    ['an unknown theme', data({ settings: { themePreference: 'neon', spendingLimitCents: null, spendingPeriod: 'Monthly' } })],
  ])('%s', async (_name, bad) => {
    expect(await parseBackup(await serializeBackup(bad, SCHEMA), SCHEMA)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('allows both halves of a transfer between your own SIMs', async () => {
    const both = data({ transactions: [tx(), tx({ id: 't2', type: 'income' })] });
    expect((await parseBackup(await serializeBackup(both, SCHEMA), SCHEMA)).ok).toBe(true);
  });
});