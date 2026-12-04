import type { SpendingAlertPeriod, SpendingPeriod } from '@/lib/period';
import { logger } from '@/lib/logging/logger';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'light' | 'dark' | 'system';

type SettingsStore = {
  themePreference: ThemePreference;
  spendingLimitCents: number | null;
  spendingPeriod: SpendingPeriod;
  spendingAlertPeriod: SpendingAlertPeriod | null;
  setSpendingLimitCents: (value: number | null) => void;
  setSpendingPeriod: (value: SpendingPeriod) => void;
  setSpendingAlertPeriod: (value: SpendingAlertPeriod | null) => void;
  setThemePreference: (value: ThemePreference) => void;
  smsScannedUntil: number;                    // epoch ms of the newest message already handled
  smsPromptShown: boolean;
  activeSim: string | null;                   // null means all SIMs
  setSmsScannedUntil: (v: number) => void;
  setSmsPromptShown: (v: boolean) => void;
  setActiveSim: (v: string | null) => void;
  lastBackupAt: number | null,
  lastBackupEmail: string | null,
  setLastBackup: (at: number | null, email: string | null) => void;
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      themePreference: 'system',
      spendingLimitCents: null,
      spendingPeriod: 'Monthly',
      spendingAlertPeriod: null,
      setSpendingLimitCents: (spendingLimitCents) => set({ spendingLimitCents }),
      setSpendingPeriod: (spendingPeriod) => set({ spendingPeriod }),
      setSpendingAlertPeriod: (spendingAlertPeriod) => set({ spendingAlertPeriod }),
      setThemePreference: (themePreference) => set({ themePreference }),
      smsScannedUntil: 0,
      smsPromptShown: false,
      activeSim: null,
      setSmsScannedUntil: (smsScannedUntil) => set({ smsScannedUntil }),
      setSmsPromptShown: (smsPromptShown) => set({ smsPromptShown }),
      setActiveSim: (activeSim) => {
        set({ activeSim });
        logger.info('settings.active_sim.changed', { state: activeSim === null ? 'all' : 'selected' });
      },
      lastBackupAt: null,
      lastBackupEmail: null,
      setLastBackup: (lastBackupAt, lastBackupEmail) => set({ lastBackupAt, lastBackupEmail }),
    }),
    { name: 'pesabudge-settings', storage: createJSONStorage(() => AsyncStorage) }
  )
);