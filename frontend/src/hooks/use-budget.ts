import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { BudgetSection, loadBudget } from '@/lib/db/budget';
import { getDb } from '@/lib/db/database';
import { errorName, logger } from '@/lib/logging/logger';
import { useDataStore } from '@/stores/data-store';

// Sections is null until first load finishes
export function useBudget() {
  const [sections, setSections] = useState<BudgetSection[] | null>(null);
  const dataVersion = useDataStore((state) => state.version);

  const reload = useCallback(async () => {
    setSections(await loadBudget(await getDb()));
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload().catch((e) => logger.error('budget.load.failed', { errorName: errorName(e) }));
    }, [dataVersion, reload])
  );

  return { sections, reload };
}