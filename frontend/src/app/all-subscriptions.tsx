import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { SubscriptionRow } from '@/components/subscriptions/subscription-row';
import { PAGE_BACKGROUND } from '@/constants/colors';
import { loadBudget, type BudgetSection } from '@/lib/db/budget';
import { getDb } from '@/lib/db/database';
import { errorName, logger } from '@/lib/logging/logger';
import { useDataStore } from '@/stores/data-store';

type DatedBudgetItem = {
  id: string;
  name: string;
  category: string;
  dueDate: string;
  amountCents: number;
  icon: string;
  backgroundColor: string;
};

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function datedItems(sections: BudgetSection[]): DatedBudgetItem[] {
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  return sections
    .filter((section) => {
      const title = section.title.trim().toLowerCase();
      return title !== 'income' && !/^savings(?:\s*&\s*investments)?$/.test(title);
    })
    .flatMap((section) =>
      section.items.flatMap((item) =>
        item.dueDate && isValidDate(item.dueDate)
          ? [{
              id: item.id,
              name: item.name,
              category: section.title,
              dueDate: item.dueDate,
              amountCents: item.amountCents,
              icon: item.icon,
              backgroundColor: item.backgroundColor,
            }]
          : []
      )
    )
    .sort((a, b) => {
      const aOverdue = a.dueDate < today;
      const bOverdue = b.dueDate < today;
      if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
      return a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name);
    });
}

export default function AllSubscriptionsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<DatedBudgetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const dataVersion = useDataStore((state) => state.version);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function fetchItems() {
        try {
          const sections = await loadBudget(await getDb());
          if (active) {
            setItems(datedItems(sections));
            setLoadError(false);
          }
        } catch (error) {
          logger.error('subscriptions.load.failed', { errorName: errorName(error) });
          if (active) setLoadError(true);
        } finally {
          if (active) {
            setLoading(false);
            setRefreshing(false);
          }
        }
      }

      void fetchItems();
      return () => {
        active = false;
      };
    }, [dataVersion, refreshKey])
  );

  const refresh = useCallback(() => {
    setRefreshing(true);
    setRefreshKey((key) => key + 1);
  }, []);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/home');
            }
          }}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={22} color="#1A1A1A" />
        </TouchableOpacity>
        <Text variant="heading" style={styles.title}>Subscriptions</Text>
        <View style={styles.headerSpacer} />
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
        ListHeaderComponent={
          <View style={styles.listHeading}>
            {/* <Text variant="heading" style={styles.sectionTitle}>Dated budget items</Text> */}
            <Text style={styles.subtitle}>
              {items.length} {items.length === 1 ? 'item' : 'items'} with a due date
            </Text>
          </View>
        }
        renderItem={({ item }) => <SubscriptionRow {...item} />}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color="#3F2FD6" style={styles.emptyState} />
          ) : loadError ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Couldn’t load budget items</Text>
              <TouchableOpacity onPress={refresh} accessibilityRole="button">
                <Text style={styles.retry}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={32} color="#817A99" />
              <Text style={styles.emptyTitle}>No dated items yet</Text>
              <Text style={styles.emptyText}>
                Add due dates to your budget items to see them here.
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: PAGE_BACKGROUND },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: { width: 32, alignItems: 'flex-start' },
  headerSpacer: { width: 32 },
  title: { fontSize: 18, color: '#1A1A1A' },
  listContent: { paddingHorizontal: 16, paddingBottom: 32, flexGrow: 1 },
  listHeading: { paddingVertical: 16 },
  sectionTitle: { fontSize: 17, color: '#1A1A1A' },
  subtitle: { color: '#77718A', fontSize: 13, marginTop: 4 },
  separator: { height: 1, backgroundColor: '#E5E3F0' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  emptyTitle: { color: '#29243A', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  emptyText: { color: '#77718A', fontSize: 13, textAlign: 'center' },
  retry: { color: '#3F2FD6', fontSize: 14, fontWeight: '600', padding: 8 },
});
