import * as LocalAuthentication from 'expo-local-authentication';
import * as Notifications from 'expo-notifications';
import type { PermissionId, PermissionInfo } from '@/lib/permissions';
import { ensurePermission, runSmsImport } from '@/lib/sms/auto-import';
import { registerSmsImportTask } from '@/lib/sms/background-import-task';
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

async function readSms(): Promise<PermissionInfo> {
  // Skip iPhones since they don't allow reading sms inbox
  if (Platform.OS !== 'android') return { id: 'sms', state: 'unavailable', canAskAgain: false };
  const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS);
  return { id: 'sms', state: granted ? 'granted' : 'denied', canAskAgain: false };
}

async function readNotifications(): Promise<PermissionInfo> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
    return { id: 'notifications', state: 'unavailable', canAskAgain: false };
  }

  const permission = await Notifications.getPermissionsAsync();
  const state = permission.granted
    ? 'granted'
    : permission.status === 'undetermined'
      ? 'undetermined'
      : 'denied';
  return { id: 'notifications', state, canAskAgain: permission.canAskAgain };
}

async function readBiometrics(): Promise<PermissionInfo> {
  if (!(await LocalAuthentication.hasHardwareAsync())) {
    return { id: 'biometrics', state: 'unavailable', canAskAgain: false };
  }
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  return { id: 'biometrics', state: enrolled ? 'granted' : 'denied', canAskAgain: false };
}

// one failing check shouldn't blank the whole list
async function safe(id: PermissionId, read: () => Promise<PermissionInfo>): Promise<PermissionInfo> {
  try {
    return await read();
  } catch (e) {
    console.warn(`permission check failed: ${id}`, e);
    return { id, state: 'unavailable', canAskAgain: false };
  }
}

/** `items` is null until the first check finishes. It refreshes when the app returns to the foreground. */
export function usePermissions() {
  const [items, setItems] = useState<PermissionInfo[] | null>(null);

  const refresh = useCallback(async () => {
    setItems(
      await Promise.all([
        safe('sms', readSms),
        safe('notifications', readNotifications),
        safe('biometrics', readBiometrics),
      ])
    );
  }, []);

  useEffect(() => {
    refresh();
    // someone may change a permission in system settings and come back
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const request = useCallback(
    async (id: PermissionId) => {
      // Trigger ensurePermission for SMS permission
      if (id === 'sms') {
        const result = await ensurePermission({ manualRetry: true });
        await refresh();

        if (result === PermissionsAndroid.RESULTS.GRANTED) {
          await runSmsImport({ force: false });
          await registerSmsImportTask().catch((e) =>
            console.warn('Could not register background SMS scanning', e)
          );
        }

        return result;
      } else if (id === 'notifications') {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', {
            name: 'PesaBudge notifications',
            importance: Notifications.AndroidImportance.DEFAULT,
          });
        }
        await Notifications.requestPermissionsAsync();
      }

      await refresh();
    },
    [refresh]
  );

  return { items, request };
}