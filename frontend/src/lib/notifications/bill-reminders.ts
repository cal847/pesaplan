import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { getDb } from '@/lib/db/database';
import { errorName, logger } from '@/lib/logging/logger';
import {
  useNotificationStore,
  type AppNotification,
  type BillReminderResponse,
} from '@/stores/notification-store';
import { useDataStore } from '@/stores/data-store';

const CATEGORY_ID = 'billReminder';
const DAYS_BEFORE_DUE = [7, 3, 1, 0] as const;
const OVERDUE_SCHEDULE_HORIZON_DAYS = 30;
const MAX_SCHEDULED_BILL_REMINDERS = 64;
const TITLE = 'Bill reminder';
const OVERDUE_TITLE = 'Bill Overdue';

type DaysBeforeDue = (typeof DAYS_BEFORE_DUE)[number];
type ReminderDb = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync' | 'runAsync'>;

type BillReminderItem = {
  id: string;
  name: string;
  sectionTitle: string;
  dueDate: string;
  dueDay: number | null;
};

type BillReminderData = {
  type: 'bill_reminder';
  eventId: string;
  reminderKey: string;
  itemId: string;
  dueDate: string;
  daysBefore?: DaysBeforeDue;
  daysOverdue?: number;
};

export type BillReminderOccurrence = {
  daysBefore: DaysBeforeDue;
  triggerDate: Date;
};

export type BillOverdueOccurrence = {
  daysOverdue: number;
  triggerDate: Date;
};

type DesiredReminder = {
  reminderKey: string;
  dueDate: string;
  triggerDate: Date;
  title: string;
  body: string;
  data: BillReminderData;
};

let categoryPromise: Promise<void> | null = null;
let reminderQueue: Promise<void> = Promise.resolve();

function isSupportedPlatform(): boolean {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = reminderQueue.then(operation);
  reminderQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

function ensureCategory(): Promise<void> {
  if (!categoryPromise) {
    categoryPromise = Notifications.setNotificationCategoryAsync(CATEGORY_ID, [
      {
        identifier: 'paid',
        buttonTitle: 'Yes',
        options: { opensAppToForeground: true },
      },
      {
        identifier: 'not_paid',
        buttonTitle: 'No',
        options: { opensAppToForeground: true },
      },
    ])
      .then(() => undefined)
      .catch((error) => {
        categoryPromise = null;
        throw error;
      });
  }
  return categoryPromise;
}

function isValidDueDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Number(yearText), Number(monthText) - 1, Number(dayText));
  return (
    date.getFullYear() === Number(yearText) &&
    date.getMonth() === Number(monthText) - 1 &&
    date.getDate() === Number(dayText)
  );
}

export function buildBillReminderOccurrences(
  dueDate: string,
  now = new Date()
): BillReminderOccurrence[] {
  if (!isValidDueDate(dueDate)) return [];

  const [year, month, day] = dueDate.split('-').map(Number);
  return DAYS_BEFORE_DUE.flatMap((daysBefore) => {
    const triggerDate = new Date(year, month - 1, day - daysBefore, 9, 0, 0, 0);
    return triggerDate.getTime() > now.getTime()
      ? [{ daysBefore, triggerDate }]
      : [];
  });
}

function dateKeyDifference(from: string, to: string): number {
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number);
  const [toYear, toMonth, toDay] = to.split('-').map(Number);
  return (
    Date.UTC(toYear, toMonth - 1, toDay) -
    Date.UTC(fromYear, fromMonth - 1, fromDay)
  ) / 86_400_000;
}

export function buildBillOverdueOccurrences(
  dueDate: string,
  now = new Date(),
  horizonDays = OVERDUE_SCHEDULE_HORIZON_DAYS
): BillOverdueOccurrence[] {
  if (!isValidDueDate(dueDate) || !Number.isInteger(horizonDays) || horizonDays < 1) {
    return [];
  }

  const today = localDateKey(now);
  const firstOverdueDay = Math.max(1, dateKeyDifference(dueDate, today));
  const [year, month, day] = dueDate.split('-').map(Number);

  return Array.from({ length: horizonDays }, (_, index) => {
    const daysOverdue = firstOverdueDay + index;
    return {
      daysOverdue,
      triggerDate: new Date(year, month - 1, day + daysOverdue, 9, 0, 0, 0),
    };
  }).filter(({ triggerDate }) => triggerDate.getTime() > now.getTime());
}

export function nextMonthlyDueDate(dueDate: string, dueDay: number): string {
  if (!isValidDueDate(dueDate) || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    throw new Error('A valid due date and recurring day are required');
  }
  const [year, month] = dueDate.split('-').map(Number);
  const monthIndex = year * 12 + month;
  const nextYear = Math.floor(monthIndex / 12);
  const nextMonth = monthIndex % 12;
  const lastDay = new Date(nextYear, nextMonth + 1, 0).getDate();
  const day = Math.min(dueDay, lastDay);
  return `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function billOverdueMessage(itemName: string, daysOverdue: number): string {
  return `Bill Overdue: ${itemName} is overdue by ${daysOverdue} Days. Already Paid (Yes/No)`;
}

export function billReminderMessage(
  itemName: string,
  sectionTitle: string,
  daysBefore: DaysBeforeDue
): string {
  const kind = /subscription/i.test(sectionTitle) ? 'subscription' : 'bill';
  const dueText = daysBefore === 0 ? 'today' : `in ${daysBefore} days`;
  return `Reminder: Your ${kind} payment for ${itemName} is due ${dueText}. Did you already pay it? (Yes, No)`;
}

function reminderKey(itemId: string, dueDate: string): string {
  return `${itemId}:${dueDate}`;
}

function eventId(itemId: string, dueDate: string, daysBefore: DaysBeforeDue): string {
  return `${itemId}:${dueDate}:${daysBefore}`;
}

function overdueEventId(itemId: string, dueDate: string, daysOverdue: number): string {
  return `${itemId}:${dueDate}:overdue:${daysOverdue}`;
}

function isDaysBeforeDue(value: unknown): value is DaysBeforeDue {
  return DAYS_BEFORE_DUE.some((daysBefore) => daysBefore === value);
}

function getReminderData(value: unknown): BillReminderData | null {
  if (typeof value !== 'object' || value === null) return null;
  const data = value as Record<string, unknown>;
  const daysBefore = isDaysBeforeDue(data.daysBefore) ? data.daysBefore : undefined;
  const daysOverdue =
    typeof data.daysOverdue === 'number' &&
    Number.isInteger(data.daysOverdue) &&
    data.daysOverdue > 0
      ? data.daysOverdue
      : undefined;
  const isCountdown = daysBefore !== undefined && data.daysOverdue === undefined;
  const isOverdue = data.daysBefore === undefined && daysOverdue !== undefined;
  if (
    data.type !== 'bill_reminder' ||
    typeof data.eventId !== 'string' ||
    typeof data.reminderKey !== 'string' ||
    typeof data.itemId !== 'string' ||
    typeof data.dueDate !== 'string' ||
    (!isCountdown && !isOverdue)
  ) {
    return null;
  }
  return {
    type: 'bill_reminder',
    eventId: data.eventId,
    reminderKey: data.reminderKey,
    itemId: data.itemId,
    dueDate: data.dueDate,
    ...(isCountdown && daysBefore !== undefined ? { daysBefore } : {}),
    ...(isOverdue && daysOverdue !== undefined ? { daysOverdue } : {}),
  };
}

function toAppNotification(
  notification: Notifications.Notification
): Omit<AppNotification, 'read'> | null {
  const data = getReminderData(notification.request.content.data);
  if (!data) return null;

  return {
    id: data.eventId,
    title: notification.request.content.title ?? TITLE,
    message: notification.request.content.body ?? '',
    createdAt: notification.date,
    billReminder: {
      reminderKey: data.reminderKey,
      itemId: data.itemId,
      dueDate: data.dueDate,
      ...(data.daysBefore !== undefined ? { daysBefore: data.daysBefore } : {}),
      ...(data.daysOverdue !== undefined ? { daysOverdue: data.daysOverdue } : {}),
    },
  };
}

function addInAppNotification(notification: Notifications.Notification): AppNotification | null {
  const appNotification = toAppNotification(notification);
  if (!appNotification) return null;
  useNotificationStore.getState().addNotification(appNotification);
  return { ...appNotification, read: false };
}

export async function collectPresentedBillReminderNotifications(): Promise<void> {
  if (!isSupportedPlatform()) return;
  const presented = await Notifications.getPresentedNotificationsAsync();
  for (const notification of presented) addInAppNotification(notification);
}

async function cancelNotificationsForReminder(key: string): Promise<void> {
  const [scheduled, presented] = await Promise.all([
    Notifications.getAllScheduledNotificationsAsync(),
    Notifications.getPresentedNotificationsAsync(),
  ]);
  const pendingIds = scheduled
    .filter((request) => getReminderData(request.content.data)?.reminderKey === key)
    .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier));
  const presentedIds = presented
    .filter((notification) => getReminderData(notification.request.content.data)?.reminderKey === key)
    .map((notification) => Notifications.dismissNotificationAsync(notification.request.identifier));
  await Promise.all([...pendingIds, ...presentedIds]);
}

export async function respondToBillReminder(
  notification: AppNotification,
  response: BillReminderResponse
): Promise<void> {
  const reminder = notification.billReminder;
  if (!reminder) return;

  if (response === 'not_paid') {
    await serialize(async () => {
      await syncBillRemindersInternal(await getDb());
      useNotificationStore.getState().setBillReminderResponse(notification.id, response);
    });
    return;
  }

  await serialize(async () => {
    const db = await getDb();
    const item = await db.getFirstAsync<{
      dueDate: string | null;
      dueDay: number | null;
    }>(
      'SELECT due_date AS dueDate, due_day AS dueDay FROM budget_items WHERE id = ?',
      [reminder.itemId]
    );

    if (item?.dueDate === reminder.dueDate) {
      const dueDay = item.dueDay ?? Number(item.dueDate.slice(8, 10));
      const nextDueDate = nextMonthlyDueDate(item.dueDate, dueDay);
      const result = await db.runAsync(
        `UPDATE budget_items
         SET due_date = ?, due_day = ?
         WHERE id = ? AND due_date = ?`,
        [nextDueDate, dueDay, reminder.itemId, reminder.dueDate]
      );
      if (result.changes === 1) {
        useDataStore.getState().bump();
      } else {
        logger.warn('bill_reminder.paid_cycle_changed_concurrently');
      }
    } else {
      logger.warn('bill_reminder.paid_cycle_stale');
    }

    useNotificationStore.getState().markBillReminderPaid(reminder.reminderKey);
    await syncBillRemindersInternal(db);
    await cancelNotificationsForReminder(reminder.reminderKey);
  });
}

async function handleNotificationResponse(
  response: Notifications.NotificationResponse
): Promise<void> {
  const notification = addInAppNotification(response.notification);
  if (!notification) return;

  if (response.actionIdentifier === 'paid') {
    await respondToBillReminder(notification, 'paid');
  } else if (response.actionIdentifier === 'not_paid') {
    await respondToBillReminder(notification, 'not_paid');
  }
}

export async function registerBillReminderNotificationListeners(): Promise<() => void> {
  if (!isSupportedPlatform()) return () => {};

  const received = Notifications.addNotificationReceivedListener((notification) => {
    addInAppNotification(notification);
    void getDb()
      .then((db) => syncBillReminders(db))
      .catch((error) =>
        logger.error('bill_reminder.sync_after_delivery.failed', {
          errorName: errorName(error),
        })
      );
  });
  const response = Notifications.addNotificationResponseReceivedListener((event) => {
    void handleNotificationResponse(event).catch((error) =>
      logger.error('bill_reminder.response_failed', { errorName: errorName(error) })
    );
  });

  try {
    await ensureCategory();
    await collectPresentedBillReminderNotifications();

    const lastResponse = await Notifications.getLastNotificationResponseAsync();
    if (lastResponse) {
      await handleNotificationResponse(lastResponse);
      await Notifications.clearLastNotificationResponseAsync();
    }
  } catch (error) {
    received.remove();
    response.remove();
    logger.error('bill_reminder.listener_setup_failed', { errorName: errorName(error) });
    throw error;
  }

  return () => {
    received.remove();
    response.remove();
  };
}

async function syncBillRemindersInternal(db: ReminderDb): Promise<void> {
  try {
    const items = await db.getAllAsync<BillReminderItem>(
      `SELECT budget_items.id, budget_items.name,
              budget_sections.title AS sectionTitle,
              budget_items.due_date AS dueDate,
              budget_items.due_day AS dueDay
       FROM budget_items
       JOIN budget_sections ON budget_sections.id = budget_items.section_id
       WHERE budget_items.due_date IS NOT NULL`
    );
    const eligibleItems = items.filter((item) =>
      /bill|subscription|essential/i.test(item.sectionTitle)
    );

    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) {
      logger.info('bill_reminder.sync_skipped', { reason: 'permission_denied' });
      return;
    }
    await ensureCategory();

    const now = new Date();
    const desired = new Map<string, DesiredReminder>();
    for (const item of eligibleItems) {
      if (!isValidDueDate(item.dueDate)) {
        logger.warn('bill_reminder.due_date_invalid');
        continue;
      }

      const key = reminderKey(item.id, item.dueDate);
      for (const occurrence of buildBillReminderOccurrences(item.dueDate, now)) {
        const id = eventId(item.id, item.dueDate, occurrence.daysBefore);
        const data: BillReminderData = {
          type: 'bill_reminder',
          eventId: id,
          reminderKey: key,
          itemId: item.id,
          dueDate: item.dueDate,
          daysBefore: occurrence.daysBefore,
        };
        desired.set(id, {
          reminderKey: key,
          dueDate: item.dueDate,
          triggerDate: occurrence.triggerDate,
          title: TITLE,
          body: billReminderMessage(item.name, item.sectionTitle, occurrence.daysBefore),
          data,
        });
      }

      for (const occurrence of buildBillOverdueOccurrences(item.dueDate, now)) {
        const id = overdueEventId(item.id, item.dueDate, occurrence.daysOverdue);
        const data: BillReminderData = {
          type: 'bill_reminder',
          eventId: id,
          reminderKey: key,
          itemId: item.id,
          dueDate: item.dueDate,
          daysOverdue: occurrence.daysOverdue,
        };
        desired.set(id, {
          reminderKey: key,
          dueDate: item.dueDate,
          triggerDate: occurrence.triggerDate,
          title: OVERDUE_TITLE,
          body: billOverdueMessage(item.name, occurrence.daysOverdue),
          data,
        });
      }
    }

    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const otherScheduledCount = scheduled.filter((request) => {
      const data = request.content.data;
      return !(typeof data === 'object' && data !== null &&
        (data as Record<string, unknown>).type === 'bill_reminder');
    }).length;
    const capacity = Math.max(0, MAX_SCHEDULED_BILL_REMINDERS - otherScheduledCount);
    const selected = [...desired.entries()]
      .sort(([, a], [, b]) => a.triggerDate.getTime() - b.triggerDate.getTime())
      .slice(0, capacity);
    const selectedIds = new Set(selected.map(([id]) => id));
    const kept = new Set<string>();
    for (const request of scheduled) {
      const rawData = request.content.data;
      const isBillReminder =
        typeof rawData === 'object' &&
        rawData !== null &&
        (rawData as Record<string, unknown>).type === 'bill_reminder';
      if (!isBillReminder) continue;
      const data = getReminderData(rawData);
      const next = data ? desired.get(data.eventId) : undefined;
      if (
        !data ||
        !next ||
        !selectedIds.has(data.eventId) ||
        request.content.title !== next.title ||
        request.content.body !== next.body ||
        data.reminderKey !== next.reminderKey ||
        data.dueDate !== next.dueDate ||
        data.daysBefore !== next.data.daysBefore ||
        data.daysOverdue !== next.data.daysOverdue
      ) {
        await Notifications.cancelScheduledNotificationAsync(request.identifier);
        continue;
      }
      if (kept.has(data.eventId)) {
        await Notifications.cancelScheduledNotificationAsync(request.identifier);
      } else {
        kept.add(data.eventId);
      }
    }

    let scheduledCount = 0;
    for (const [id, next] of selected) {
      if (kept.has(id)) continue;
      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: next.title,
            body: next.body,
            sound: 'default',
            categoryIdentifier: CATEGORY_ID,
            data: next.data,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: next.triggerDate,
            channelId: 'default',
          },
        });
        scheduledCount++;
      } catch (error) {
        logger.error('bill_reminder.schedule_failed', { errorName: errorName(error) });
      }
    }
    if (selected.length < desired.size) {
      logger.warn('bill_reminder.schedule_capacity_reached', {
        count: desired.size - selected.length,
      });
    }
    logger.info('bill_reminder.sync_completed', { count: scheduledCount });
  } catch (error) {
    logger.error('bill_reminder.sync_failed', { errorName: errorName(error) });
    throw error;
  }
}

export function syncBillReminders(db: ReminderDb): Promise<void> {
  if (!isSupportedPlatform()) return Promise.resolve();
  return serialize(() => syncBillRemindersInternal(db));
}
