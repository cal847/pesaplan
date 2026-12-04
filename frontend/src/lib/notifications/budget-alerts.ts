import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { loadBudget } from '@/lib/db/budget';
import { errorName, logger } from '@/lib/logging/logger';
import { periodBounds, type SpendingAlertPeriod, type SpendingPeriod } from '@/lib/period';
import { useNotificationStore } from '@/stores/notification-store';
import { useSettingsStore } from '@/stores/settings-store';

import { getThresholdTransitions } from './thresholds';

const BUDGET_THRESHOLDS = [50, 80, 100] as const;
const LIMIT_THRESHOLDS = [50, 100] as const;
const BUDGET_STATE_KEY = 'pesabudge-budget-thresholds';
const LIMIT_STATE_KEY = 'pesabudge-limit-thresholds';

type BudgetAlertDb = Pick<
  SQLiteDatabase,
  'runAsync' | 'getAllAsync' | 'getFirstAsync'
>;

type AlertState = {
  identity: string;
  sent: number[];
};

async function persistAlertState(
  key: string,
  state: AlertState,
  operation: 'budget' | 'limit'
): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(state));
  } catch (error) {
    logger.error('notification.threshold_state.persist_failed', {
      operation,
      errorName: errorName(error),
    });
    throw error;
  }
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function expenseTotal(
  db: Pick<SQLiteDatabase, 'getFirstAsync'>,
  from: string,
  to: string
): Promise<number> {
  const row = await db.getFirstAsync<{ amount: number }>(
    `SELECT COALESCE(SUM(amount_cents), 0) AS amount
     FROM transactions
     WHERE type = 'expense' AND occurred_at >= ? AND occurred_at < ?`,
    [from, to]
  );
  return row?.amount ?? 0;
}

async function readAlertState(key: string): Promise<AlertState | null> {
  let stored: string | null;
  try {
    stored = await AsyncStorage.getItem(key);
  } catch (error) {
    logger.error('notification.threshold_state.read_failed', { errorName: errorName(error) });
    throw error;
  }
  if (!stored) return null;

  try {
    const parsed: unknown = JSON.parse(stored);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'identity' in parsed &&
      typeof parsed.identity === 'string' &&
      'sent' in parsed &&
      Array.isArray(parsed.sent) &&
      parsed.sent.every((value) => typeof value === 'number')
    ) {
      return { identity: parsed.identity, sent: parsed.sent };
    }
  } catch (error) {
    logger.warn('notification.threshold_state.invalid', { errorName: errorName(error) });
  }

  logger.warn('notification.threshold_state.reset');
  await AsyncStorage.removeItem(key);
  return null;
}

async function evaluateThresholds({
  key,
  identity,
  usedCents,
  limitCents,
  period,
  thresholds,
  title,
  messagePrefix,
  unit,
}: {
  key: string;
  identity: string;
  usedCents: number;
  limitCents: number;
  period: SpendingPeriod | SpendingAlertPeriod;
  thresholds: readonly number[];
  title: string;
  messagePrefix: string;
  unit: 'budget' | 'limit';
}) {
  const previous = await readAlertState(key);
  const previouslySent = previous?.identity === identity ? previous.sent : [];
  const percentUsed = limitCents > 0 ? (usedCents / limitCents) * 100 : 0;
  const { active, triggered } = getThresholdTransitions(
    percentUsed,
    previouslySent,
    thresholds
  );

  for (const threshold of triggered) {
    const message = `${messagePrefix}: You've used ${threshold}% of your ${period.toLowerCase()} ${unit}`;
    try {
      await Notifications.scheduleNotificationAsync({
        content: { title, body: message, sound: 'default' },
        trigger: null,
      });
    } catch (error) {
      logger.error('notification.threshold.schedule_failed', {
        operation: unit,
        percent: threshold,
        errorName: errorName(error),
      });
      continue;
    }

    active.push(threshold);
    logger.info('notification.threshold.scheduled', {
      operation: unit,
      percent: threshold,
      period,
    });
    useNotificationStore.getState().addNotification({
      id: `${key}-${identity}-${threshold}-${Date.now()}`,
      title,
      message,
      createdAt: Date.now(),
    });
    await persistAlertState(key, { identity, sent: active }, unit);
  }

  await persistAlertState(key, { identity, sent: active }, unit);
}

let checkQueue: Promise<void> = Promise.resolve();

export function checkBudgetThresholds(db: BudgetAlertDb): Promise<void> {
  const check = checkQueue.then(() => checkBudgetThresholdsOnce(db));
  checkQueue = check.catch(() => {});
  return check;
}

async function checkBudgetThresholdsOnce(db: BudgetAlertDb): Promise<void> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;

  const settings = useSettingsStore.getState();
  const budgetPeriod = settings.spendingPeriod;
  const budgetRange = periodBounds(budgetPeriod);
  const [sections, budgetSpent] = await Promise.all([
    loadBudget(db),
    expenseTotal(db, budgetRange.from, budgetRange.to),
  ]);
  const budgetCents = sections
    .filter((section) => {
      const title = section.title.trim().toLowerCase();
      return title !== 'income' && title !== 'savings & investments';
    })
    .reduce((sum, section) => sum + section.totalCents, 0);

  await evaluateThresholds({
    key: BUDGET_STATE_KEY,
    identity: `${budgetRange.from}:${budgetRange.to}:${budgetCents}`,
    usedCents: budgetSpent,
    limitCents: budgetCents,
    period: budgetPeriod,
    thresholds: BUDGET_THRESHOLDS,
    title: 'Budget Alert',
    messagePrefix: 'Budget Alert',
    unit: 'budget',
  });

  const limitPeriod = settings.spendingAlertPeriod;
  const spendingLimitCents = settings.spendingLimitCents;
  if (limitPeriod && spendingLimitCents !== null) {
    const limitRange = periodBounds(limitPeriod);
    const spent =
      limitPeriod === budgetPeriod
        ? budgetSpent
        : await expenseTotal(db, limitRange.from, limitRange.to);
    await evaluateThresholds({
      key: LIMIT_STATE_KEY,
      identity: `${limitRange.from}:${limitRange.to}:${spendingLimitCents}`,
      usedCents: spent,
      limitCents: spendingLimitCents,
      period: limitPeriod,
      thresholds: LIMIT_THRESHOLDS,
      title: 'Spending Limit',
      messagePrefix: 'Spending Limit',
      unit: 'limit',
    });
  } else {
    await persistAlertState(LIMIT_STATE_KEY, { identity: 'disabled', sent: [] }, 'limit');
  }
}
