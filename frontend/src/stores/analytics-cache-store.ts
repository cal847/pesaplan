import { create } from 'zustand';

import type { AnalyticsData } from '@/hooks/use-analytics';

type AnalyticsCacheState = {
  cache: Record<string, AnalyticsData>;
  setCache: (key: string, value: AnalyticsData) => void;
  clearCache: () => void;
};

export const useAnalyticsCacheStore = create<AnalyticsCacheState>(
  (set) => ({
    cache: {},

    setCache: (key, value) => {
      if (__DEV__) {
        console.log(
          '[AnalyticsCache] Saving cache'
        );
      }

      set((state) => ({
        cache: {
          ...state.cache,
          [key]: value,
        },
      }));
    },

    clearCache: () => {
      if (__DEV__) {
        console.log(
          '[AnalyticsCache] Clearing cache'
        );
      }

      set({ cache: {} });
    },
  })
);