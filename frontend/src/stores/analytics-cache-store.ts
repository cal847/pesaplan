import { create } from 'zustand';

import type { AnalyticsData } from '@/hooks/use-analytics';
import { logger } from '@/lib/logging/logger';

type AnalyticsCacheState = {
  cache: Record<string, AnalyticsData>;
  setCache: (key: string, value: AnalyticsData) => void;
  clearCache: () => void;
};

export const useAnalyticsCacheStore = create<AnalyticsCacheState>(
  (set) => ({
    cache: {},

    setCache: (key, value) => {
      logger.debug('analytics.cache.updated');

      set((state) => ({
        cache: {
          ...state.cache,
          [key]: value,
        },
      }));
    },

    clearCache: () => {
      logger.debug('analytics.cache.cleared');

      set({ cache: {} });
    },
  })
);