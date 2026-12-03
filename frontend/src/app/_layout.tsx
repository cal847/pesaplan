
import { useFonts } from 'expo-font';

import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
} from 'expo-router';

import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import './debug-appearance';

import { APP_FONT_ASSETS } from '@/components/app-text';
import { LockGate } from '@/components/lock/lock-gate';
import { usePermissions } from '@/hooks/use-permissions';
import { runSmsImport } from '@/lib/sms/auto-import';
import { registerSmsImportTask } from '@/lib/sms/background-import-task';
import { useLockStore } from '@/stores/lock-store';
import { useSettingsStore } from '@/stores/settings-store';

// Keep native splash visible while the app loads.
SplashScreen.preventAutoHideAsync();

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
    if (!items) return;

    const notifications = items.find(
      (permission) => permission.id === 'notifications'
    );

    if (notifications?.state === 'granted') return;

    void request('notifications');
  }, [items, request]);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      await runSmsImport({ force: false });

      if (cancelled) return;
      await registerSmsImportTask().catch((e) =>
        console.warn('Could not register background SMS scanning', e)
      );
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
      await useLockStore.getState().init();

      if (cancelled) return;

      setAppReady(true);
      // await SplashScreen.hideAsync();
    }

    void prepare();

    return () => {
      cancelled = true;
    };
  }, [fontsLoaded]);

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
