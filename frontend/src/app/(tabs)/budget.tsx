/**
 * Budget screen. Handles:
 * 1. Rendering category sections, budget cards and budget manipulation.
 * 
 */
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

import { Text } from '@/components/app-text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BudgetItem, BudgetItemInput } from '@/components/budget/budget-data';
import { getDefaultBudgetColor } from '@/components/budget/budget-theme';
import { CategorySection } from '@/components/budget/category-section';
import { EditBudgetModal } from '@/components/budget/edit-budget-modal';
import { EditCategoryModal } from '@/components/budget/edit-category-modal';
import { EditLimitModal } from '@/components/budget/edit-limit-modal';
import { JiggleLimit } from '@/components/budget/jiggle-card';
import { ConfirmDeleteModal } from '@/components/shared/confimr-delete';
import { DropdownPicker } from '@/components/shared/dropdown-picker';
import { Color } from '@/components/ui/color-pallete';
import { PAGE_BACKGROUND } from '@/constants/colors';
import { useBudget } from '@/hooks/use-budget';
import { addItem, deleteItem, renameSection, updateItem } from '@/lib/db/budget';
import { getDb } from '@/lib/db/database';
import { errorName, logger } from '@/lib/logging/logger';
import { checkBudgetThresholds } from '@/lib/notifications/budget-alerts';
import { syncBillReminders } from '@/lib/notifications/bill-reminders';
import type { SpendingPeriod } from '@/lib/period';
import { formatKsh } from '@/lib/sms/money';
import { useSettingsStore } from '@/stores/settings-store';

const PERIODS = ['Daily', 'Weekly', 'Monthly'];
type Editor = { sectionId: string; sectionTitle: string; item: BudgetItem | null };

export default function BudgetScreen() {
  const router = useRouter();
  const period = useSettingsStore((s) => s.spendingPeriod);
  const setPeriod = useSettingsStore((s) => s.setSpendingPeriod);

  const limitCents = useSettingsStore((s) => s.spendingLimitCents);
  const setLimitCents = useSettingsStore((s) => s.setSpendingLimitCents);
  const alertPeriod = useSettingsStore((s) => s.spendingAlertPeriod);
  const setAlertPeriod = useSettingsStore((s) => s.setSpendingAlertPeriod);

  const { sections, reload } = useBudget()

  const [editMode, setEditMode] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);

  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [limitModalOpen, setLimitModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<BudgetItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // names already used in the section being edited, minus the item's own name
  const editingSection = sections?.find((s) => s.id === editor?.sectionId);
  const takenNames = (editingSection?.items ?? [])
    .map((i) => i.name)
    .filter((n) => n !== editor?.item?.name);

  async function refreshThresholdAlerts() {
    try {
      await checkBudgetThresholds(await getDb());
    } catch (error) {
      logger.error('budget.threshold_check.failed_after_settings_change', {
        errorName: errorName(error),
      });
    }
  }

  async function refreshBillReminders() {
    try {
      await syncBillReminders(await getDb());
    } catch (error) {
      logger.error('budget.bill_reminder_sync.failed', {
        errorName: errorName(error),
      });
    }
  }

  // Every change writes to the database and then reloads.
  async function mutate(action: () => Promise<string | void>, duplicateText: string) {
    let changed = false;
    try {
      if ((await action()) === 'duplicate') {
        Alert.alert('Already in use', duplicateText);
      } else {
        changed = true;
      }
    } catch (e) {
      logger.error('budget.settings_change.failed', { errorName: errorName(e) });
      Alert.alert('Something went wrong', "Your change couldn't be saved.");
    } finally {
      await reload().catch((error) =>
        logger.error('budget.reload.failed', { errorName: errorName(error) })
      );
    }
    if (changed) {
      await refreshThresholdAlerts();
      await refreshBillReminders();
      await reload().catch((error) =>
        logger.error('budget.reload_after_reminder_sync.failed', {
          errorName: errorName(error),
        })
      );
    }
  }

  function saveItem(value: BudgetItemInput) {
    if (!editor) return;
    const { sectionId, item } = editor;
    mutate(async () => {
      const db = await getDb();
      return item ? updateItem(db, item.id, value) : addItem(db, sectionId, value);
    }, 'An item with that name already exists in this category.');
  }
  
  function saveRename(newTitle: string) {
    if (!renaming) return;
    const { id } = renaming;
    mutate(
      async () => renameSection(await getDb(), id, newTitle),
      'A category with that name already exists.'
    );
  }

  async function confirmDelete() {
    if (!itemToDelete) return;
    setIsDeleting(true);
    await mutate(async () => deleteItem(await getDb(), itemToDelete.id), '');
    setIsDeleting(false);
    setItemToDelete(null);
  }

  const isEmpty = !!sections && sections.every((s) => s.items.length === 0);
  const { incomeCents, expenseCents } = (sections ?? []).reduce(
    (totals, section) => {
      const title = section.title.trim().toLowerCase();

      const isIncome = title === 'income';
      const isSavings = title === 'savings & investments';

      return {
        incomeCents: isIncome
          ? totals.incomeCents + section.totalCents
          : totals.incomeCents,

        expenseCents: isIncome || isSavings
          ? totals.expenseCents
          : totals.expenseCents + section.totalCents,
      };
    },
    { incomeCents: 0, expenseCents: 0 }
  );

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
        >
          <Ionicons name="chevron-back" size={22} color="#1A1A1A" />
        </TouchableOpacity>

        <Text variant="heading" style={styles.title}>My Budget</Text>

        <TouchableOpacity onPress={() => setEditMode((v) => !v)}>
          <Ionicons name={editMode ? 'checkmark' : 'pencil'} size={25} color="#2e0359" />
        </TouchableOpacity>
      </View>

      <View style={styles.subHeader}>
        {editMode && (
          <View style={styles.settingsRow}>
            <JiggleLimit
              amount={limitCents === null ? 'Not set' : formatKsh(limitCents)}
              editMode={editMode}
              onPress={() => setLimitModalOpen(true)}
            />
            <View style={styles.periodControl}>
              <Text style={styles.periodLabel}>Budget Period:</Text>
              <DropdownPicker
                label="Budget Period"
                options={PERIODS}
                selected={period}
                onSelect={(v) => {
                  setPeriod(v as SpendingPeriod);
                  void refreshThresholdAlerts();
                }}
              />
            </View>
          </View>
        )}
        <View style={styles.totalsRow}>
          <Text style={[styles.totalBudget, {color: Color.green[800]}]}>
            {formatKsh(incomeCents)}
          </Text>

          <Text style={[styles.totalBudget, {color: Color.red[800]}]}>
            {formatKsh(expenseCents)}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {isEmpty && !editMode && (
          <Text style={styles.hint}>
            Nothing here yet. Tap the pencil to add your first budget items.
          </Text>
        )}

        {(sections ?? []).map((section, index) => (
        <View key={section.id}>
          <CategorySection
            title={section.title}
            total={formatKsh(section.totalCents)}
            items={section.items}
            editMode={editMode}
            index={index}
            onItemPress={(item) =>
              setEditor({
                sectionId: section.id,
                sectionTitle: section.title,
                item,
              })
            }
            onAddPress={() =>
              setEditor({
                sectionId: section.id,
                sectionTitle: section.title,
                item: null,
              })
            }
            onTitlePress={() =>
              setRenaming({
                id: section.id,
                title: section.title,
              })
            }
            onItemDelete={(item) => setItemToDelete(item)}
          />

          {index < (sections?.length ?? 0) - 1 && (
            <View style={styles.sectionDivider} />
          )}
        </View>
      ))}
      </ScrollView>

      <EditBudgetModal
        visible={!!editor}
        item={editor?.item ?? null}
        sectionTitle={editor?.sectionTitle}
        defaultColor={getDefaultBudgetColor(
          editor?.sectionTitle ?? ''
        )}
        takenNames={takenNames}
        onClose={() => setEditor(null)}
        onSave={saveItem}
      />

      <EditCategoryModal
        visible={!!renaming}
        currentTitle={renaming?.title ?? ''}
        onClose={() => setRenaming(null)}
        onSave={(newTitle) => {
          saveRename(newTitle);
          setRenaming(null);
        }}
      />

      <EditLimitModal
        visible={limitModalOpen}
        currentLimitCents={limitCents}
        currentPeriod={alertPeriod}
        onClose={() => setLimitModalOpen(false)}
        onSave={(valueCents, nextPeriod) => {
          setLimitCents(valueCents);
          setAlertPeriod(nextPeriod);
          void refreshThresholdAlerts();
        }}
      />

      <ConfirmDeleteModal
        visible={!!itemToDelete}
        title="Delete budget item?"
        message={`Are you sure you want to delete “${
          itemToDelete?.name ?? ''
        }”?`}
        loading={isDeleting}
        onCancel={() => setItemToDelete(null)}
        onConfirm={confirmDelete}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: PAGE_BACKGROUND
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: {
    fontSize: 18,
    color: '#1A1A1A',
  },
  subHeader: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 34,
    marginBottom: 12,
  },
  periodControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  periodLabel: {
    color: '#333',
    fontSize: 13,
    fontWeight: '600',
  },
  totalBudget: {
    fontSize: 16,
    fontWeight: '500',
    marginVertical: 5
  },
  totalsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  hint: {
    textAlign: 'center',
    color: '#888',
    fontSize: 13,
    marginBottom: 16
  },
  scroll: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    paddingBottom: 80
  },
  sectionDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#7089b264',
    marginVertical: 14,
  },
});