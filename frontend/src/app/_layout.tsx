
import { useFonts } from 'expo-font';

import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
} from 'expo-router';

import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { AppState, Appearance, Platform, useColorScheme } from 'react-native';

import './debug-appearance';

import { APP_FONT_ASSETS } from '@/components/app-text';
import { LockGate } from '@/components/lock/lock-gate';
import { usePermissions } from '@/hooks/use-permissions';
import { getDb } from '@/lib/db/database';
import { errorName, logger } from '@/lib/logging/logger';
import {
  collectPresentedBillReminderNotifications,
  registerBillReminderNotificationListeners,
  syncBillReminders,
} from '@/lib/notifications/bill-reminders';
import { runSmsImport } from '@/lib/sms/auto-import';
import { registerSmsImportTask } from '@/lib/sms/background-import-task';
import { useLockStore } from '@/stores/lock-store';
import { useSettingsStore } from '@/stores/settings-store';

// Keep native splash visible while the app loads.
void SplashScreen.preventAutoHideAsync().catch((error) =>
  logger.warn('app.splash_screen.prevent_auto_hide_failed', {
    errorName: errorName(error),
  })
);

export default function RootLayout() {
  const [fontsLoaded] = useFonts(APP_FONT_ASSETS);
  const [appReady, setAppReady] = useState(false);

  const { items, request } = usePermissions();
  const colorScheme = useColorScheme();
  const themePreference = useSettingsStore((s) => s.themePreference);

  useEffect(() => {
    Appearance.setColorScheme(
      themePreference === 'light' || themePreference === 'dark'
        ? themePreference
        : 'unspecified'
    );
  }, [themePreference]);

  useEffect(() => {
    let cancelled = false;
    let removeListeners = () => {};
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void collectPresentedBillReminderNotifications().catch((error) =>
        logger.error('app.bill_reminder_in_app_sync.failed', {
          errorName: errorName(error),
        })
      );
      void getDb()
        .then((db) => syncBillReminders(db))
        .catch((error) =>
          logger.error('app.bill_reminder_sync_on_resume.failed', {
            errorName: errorName(error),
          })
        );
    });

    void registerBillReminderNotificationListeners()
      .then((remove) => {
        if (cancelled) remove();
        else removeListeners = remove;
      })
      .catch((error) =>
        logger.error('app.bill_reminder_listeners.failed', {
          errorName: errorName(error),
        })
      );

    return () => {
      cancelled = true;
      removeListeners();
      appStateSubscription.remove();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      const startedAt = Date.now();
      logger.info('app.boot.started', { platform: Platform.OS });
      try {
        await runSmsImport({ force: false });

        if (cancelled) return;
        await registerSmsImportTask().catch((error) =>
          logger.warn('background.sms_task.registration_failed', {
            errorName: errorName(error),
          })
        );
        const durationMs = Date.now() - startedAt;
        logger.info('app.boot.completed', { durationMs });
        logger.slow('app.boot', durationMs);
      } catch (error) {
        logger.error('app.boot.failed', { errorName: errorName(error) });
      }
    }

    void boot();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!fontsLoaded) return;

    let cancelled = false;

    async function prepare() {
      try {
        await useLockStore.getState().init();

        if (cancelled) return;

        setAppReady(true);
        logger.info('app.ready', { platform: Platform.OS });
        // await SplashScreen.hideAsync();
      } catch (error) {
        logger.fatal('app.initialization.failed', { errorName: errorName(error) });
      }
    }

    void prepare();

    return () => {
      cancelled = true;
    };
  }, [fontsLoaded]);


  useEffect(() => {
    if (!items) return;

    const notifications = items.find(
      (permission) => permission.id === 'notifications'
    );

    if (notifications?.state === 'granted') return;

    void request('notifications').catch((error) =>
      logger.error('app.notification_permission_request.failed', {
        errorName: errorName(error),
      })
    );
  }, [items, request]);

  useEffect(() => {
    const notificationPermission = items?.find(
      (permission) => permission.id === 'notifications'
    );
    if (!appReady || notificationPermission?.state !== 'granted') {
      return;
    }

    void getDb()
      .then((db) => syncBillReminders(db))
      .catch((error) =>
        logger.error('app.bill_reminder_sync.failed', {
          errorName: errorName(error),
        })
      );
  }, [appReady, items]);
  
  if (!appReady) {
    return null;
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <LockGate>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen
            name="index"
            options={{
              animation: 'fade',
              gestureEnabled: false,
            }}
          />

          <Stack.Screen
            name="unlock"
            options={{
              headerShown: false,
              gestureEnabled: false,
              animation: 'fade',
            }}
          />

          <Stack.Screen
            name="(tabs)"
            options={{
              animation: 'fade',
              gestureEnabled: false,
            }}
          />

          <Stack.Screen name="all-subscriptions" />
          <Stack.Screen name="all-transactions" />
        </Stack>
      </LockGate>
    </ThemeProvider>
  );
}
