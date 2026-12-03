import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';

import { getDb } from '@/lib/db/database';
import { errorName, logger } from '@/lib/logging/logger';
import { syncBillReminders } from '@/lib/notifications/bill-reminders';

import { runSmsImport } from './auto-import';

const SMS_IMPORT_TASK = 'pesabudge-sms-inbox-scan';

TaskManager.defineTask(SMS_IMPORT_TASK, async ({ error }) => {
  if (error) {
    logger.error('background.sms_task.failed', { errorName: errorName(error) });
    return BackgroundTask.BackgroundTaskResult.Failed;
  }

  const startedAt = Date.now();
  logger.info('background.sms_task.started');
  try {
    await runSmsImport({ background: true });
    try {
      await syncBillReminders(await getDb());
    } catch (syncError) {
      logger.error('background.bill_reminder_sync.failed', {
        errorName: errorName(syncError),
      });
    }
    const durationMs = Date.now() - startedAt;
    logger.info('background.sms_task.completed', { durationMs });
    logger.slow('background.sms_task', durationMs);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    logger.error('background.sms_task.failed', { errorName: errorName(error) });
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerSmsImportTask(): Promise<void> {
  if (Platform.OS !== 'android') {
    logger.debug('background.sms_task.registration_skipped', { reason: 'unsupported_platform' });
    return;
  }
  if (!(await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS))) {
    logger.debug('background.sms_task.registration_skipped', { reason: 'sms_permission_missing' });
    return;
  }
  if (!(await TaskManager.isAvailableAsync())) {
    logger.warn('background.sms_task.unavailable');
    return;
  }

  const status = await BackgroundTask.getStatusAsync();
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) {
    logger.warn('background.sms_task.registration_skipped', { reason: 'background_execution_unavailable' });
    return;
  }

  if (!(await TaskManager.isTaskRegisteredAsync(SMS_IMPORT_TASK))) {
    await BackgroundTask.registerTaskAsync(SMS_IMPORT_TASK, { minimumInterval: 15 });
    logger.info('background.sms_task.registered');
  } else {
    logger.debug('background.sms_task.already_registered');
  }
}
