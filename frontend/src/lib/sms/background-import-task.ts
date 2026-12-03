import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';

import { runSmsImport } from './auto-import';

const SMS_IMPORT_TASK = 'pesabudge-sms-inbox-scan';

TaskManager.defineTask(SMS_IMPORT_TASK, async ({ error }) => {
  if (error) {
    console.warn('Background SMS scan task failed', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }

  try {
    await runSmsImport({ background: true });
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    console.warn('Background SMS scan failed', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerSmsImportTask(): Promise<void> {
  if (Platform.OS !== 'android') return;
  if (!(await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS))) return;
  if (!(await TaskManager.isAvailableAsync())) return;

  const status = await BackgroundTask.getStatusAsync();
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;

  if (!(await TaskManager.isTaskRegisteredAsync(SMS_IMPORT_TASK))) {
    await BackgroundTask.registerTaskAsync(SMS_IMPORT_TASK, { minimumInterval: 15 });
  }
}
