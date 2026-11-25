import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { Text, TextInput } from '@/components/app-text';
import { CustomDatePicker } from '@/components/transactions/custom-date-range-picker';
import type { BudgetIcon } from '@/lib/db/budget';
import { centsToPlain, formatKsh, kshToCents } from '@/lib/sms/money';
import type { BudgetItem, BudgetItemInput } from './budget-data';
import { BUDGET_ICON_OPTIONS, getBudgetIcon } from './budget-icons';
import { getBudgetCategoryTheme } from './budget-theme';

const COLOR_OPTIONS = [
  ...getBudgetCategoryTheme('Income').colors,
  ...getBudgetCategoryTheme('Bills').colors,
  ...getBudgetCategoryTheme('Subscriptions').colors,
  ...getBudgetCategoryTheme('Savings & Investments').colors,
  ...getBudgetCategoryTheme('Debt').colors,
];

type Props = {
  visible: boolean;
  item: BudgetItem | null;
  sectionTitle?: string;
  defaultColor?: string;
  takenNames: string[];
  onClose: () => void;
  onSave: (value: BudgetItemInput) => void;
};

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    year >= 1000 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Formats date to YYYY-MM-DD
function dateToValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateFromValue(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function formatDate(value: string): string {
  return dateFromValue(value).toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function EditBudgetModal({ visible, item, sectionTitle, defaultColor, takenNames, onClose, onSave }: Props) {
  const [heading, setHeading] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [icon, setIcon] = useState<BudgetIcon>(BUDGET_ICON_OPTIONS[0]);
  const [color, setColor] = useState(COLOR_OPTIONS[0]);

  const [dueDate, setDueDate] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const normalizedSectionTitle = sectionTitle?.trim().toLowerCase() ?? '';
  const supportsDueDate = /bill|subscription|essential/.test(normalizedSectionTitle);

  useEffect(() => {
    if (!visible) return;
    setHeading(item ? `Edit ${item.name}` : `Add to ${sectionTitle ?? 'category'}`);
    setName(item?.name ?? '');
    setAmount(item ? String(centsToPlain(item.amountCents)) : '');
    setIcon(getBudgetIcon(item?.icon ?? BUDGET_ICON_OPTIONS[0]));
    setColor(item?.backgroundColor ?? COLOR_OPTIONS[0]);
    setDueDate(item?.dueDate ?? '');
    setShowDatePicker(false);
  }, [visible, item, sectionTitle]);

  function handleAmount(raw: string) {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const dot = cleaned.indexOf('.');
    if (dot === -1) return setAmount(cleaned);
    const decimals = cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    setAmount(`${cleaned.slice(0, dot)}.${decimals}`);
  }

  const trimmed = name.trim();
  const value = parseFloat(amount);
  const duplicate = takenNames.some((n) => n.toLowerCase() === trimmed.toLowerCase());
  const dateValid =
    !supportsDueDate ||
    dueDate.trim() === '' ||
    isValidDate(dueDate.trim());
  const formattedDueDate = dueDate && isValidDate(dueDate) ? formatDate(dueDate) : null;

  const valid = trimmed.length > 0 && Number.isFinite(value) && value > 0 && !duplicate && dateValid;
  

  function submit() {
    if (!valid) return;
    onSave({
      icon,
      name: trimmed,
      amountCents: kshToCents(amount),
      backgroundColor: color,
      dueDate: supportsDueDate ? dueDate.trim() || null : null,
    });
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheet}>
          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
            <Text variant="heading" style={styles.title}>{heading}</Text>

            <View style={[styles.preview, { backgroundColor: color }]}>
              <Ionicons name={icon} size={22} color="#0F172A" />
              <Text style={styles.previewName} numberOfLines={1}>
                {trimmed || 'Name'}
              </Text>
              <Text style={styles.previewAmount}>
                {formatKsh(kshToCents(amount || '0'))}
              </Text>
            </View>

            <Text style={styles.label}>Title</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              maxLength={16} 
              placeholder="e.g. Groceries"
              placeholderTextColor="#AAA"
            />
            {duplicate && <Text style={styles.error}>That name is already used in this category.</Text>}

            <Text style={styles.label}>Amount (Ksh)</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={handleAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor="#AAA"
            />
            {supportsDueDate && (
              <View>
                <Text style={styles.label}>Due Date (Optional)</Text>
                <View style={styles.dateRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={formattedDueDate ? `Due date ${formattedDueDate}` : 'Select a due date'}
                    onPress={() => setShowDatePicker(true)}
                    style={styles.dateInput}>
                    <Ionicons name="calendar-outline" size={18} color="#777" />
                    <Text
                      numberOfLines={1}
                      style={[styles.dateText, !formattedDueDate && styles.datePlaceholder]}>
                      {formattedDueDate ?? 'Select a due date'}
                    </Text>
                  </Pressable>
                  {!!dueDate && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear due date"
                      onPress={() => setDueDate('')}
                      hitSlop={8}
                      style={styles.clearDate}>
                      <Ionicons name="close-circle" size={20} color="#777" />
                    </Pressable>
                  )}
                </View>

                {!dateValid && (
                  <Text style={styles.error}>
                    Please choose a valid due date.
                  </Text>
                )}
              </View>
            )}

            <Text style={styles.label}>Icon</Text>
            <View style={styles.grid}>
              {BUDGET_ICON_OPTIONS.map((iconName) => (
                <Pressable
                  key={iconName}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${iconName.replace(/-outline$/, '').replace(/-/g, ' ')} icon`}
                  accessibilityState={{ selected: iconName === icon }}
                  onPress={() => setIcon(iconName)}
                  style={[styles.iconCell, iconName === icon && styles.iconCellActive]}>
                  <Ionicons name={iconName} size={22} color="#2E2454" />
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Colour</Text>
            <View style={styles.grid}>
              {COLOR_OPTIONS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setColor(c)}
                  style={[styles.swatch, { backgroundColor: c }, c === color && styles.swatchActive]}
                />
              ))}
            </View>
            
            <Pressable
              style={[styles.saveButton, !valid && styles.saveDisabled]}
              disabled={!valid}
              onPress={submit}>
              <Text style={styles.saveText}>Save</Text>
            </Pressable>
          </ScrollView>
        </View>
        <CustomDatePicker
          visible={showDatePicker}
          initialDate={dueDate && isValidDate(dueDate) ? dateFromValue(dueDate) : null}
          onCancel={() => setShowDatePicker(false)}
          onDone={(date) => {
            setDueDate(dateToValue(date));
            setShowDatePicker(false);
          }}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFF',
    borderRadius: 24,
    maxHeight: '90%',
  },
  formScroll: {
    flexGrow: 0,
  },
  content: { padding: 24 },
  title: {
    fontSize: 18,
    marginBottom: 16,
  },
  preview: { alignSelf: 'center', width: 108, borderRadius: 14, padding: 10, marginBottom: 8 },
  previewName: { fontWeight: '700', fontSize: 12, marginTop: 4, color: '#1A1A1A' },
  previewAmount: { fontSize: 11, color: '#333', marginTop: 2 },
  label: { fontSize: 13, color: '#888', marginTop: 14, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#DDD', borderRadius: 10, padding: 10, fontSize: 15 },
  error: { fontSize: 12, color: '#D6393F', marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconCell: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6F5FA',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  iconCellActive: { borderColor: '#4B0082', backgroundColor: '#EDE9FF' },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: 'transparent' },
  swatchActive: { borderColor: '#4B0082' },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateInput: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateText: { fontSize: 15, color: '#222' },
  datePlaceholder: { color: '#AAA' },
  clearDate: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButton: {
    backgroundColor: '#0c8e05b9',
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 28,
  },
  saveDisabled: { opacity: 0.4 },
  saveText: { color: '#FFF', fontWeight: '700' },
});