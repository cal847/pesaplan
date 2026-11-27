import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';

import { Text, TextInput } from '@/components/app-text';
import { CustomDatePicker } from '@/components/transactions/custom-date-range-picker';
import { isValidGoalDeadline } from '@/lib/db/goals';
import { kshToCents } from '@/lib/sms/money';

export type GoalFormData = {
  title: string;
  amount: string;
  deadline: string;
  priority: boolean;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: GoalFormData) => Promise<boolean>;
};

export function AddGoalModal({ visible, onClose, onSubmit }: Props) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [priority, setPriority] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle('');
    setAmount('');
    setDeadline('');
    setShowDatePicker(false);
    setPriority(false);
    setSaving(false);
  }, [visible]);

  function handleAmount(raw: string) {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const dot = cleaned.indexOf('.');
    if (dot === -1) return setAmount(cleaned);
    const decimals = cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    setAmount(`${cleaned.slice(0, dot)}.${decimals}`);
  }

  const amountValue = Number(amount);
  const todayValue = dateToValue(new Date());
  const valid =
    title.trim().length > 0 &&
    Number.isFinite(amountValue) &&
    amountValue > 0 &&
    kshToCents(amount) > 0 &&
    isValidGoalDeadline(deadline);

  async function submit() {
    if (!valid || saving) return;
    setSaving(true);
    try {
      const saved = await onSubmit({ title: title.trim(), amount, deadline, priority });
      if (saved) onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheet}>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
            <Text variant="heading" style={styles.title}>Add A New Goal</Text>

            <Text style={styles.label}>Goal title</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Travel to Mumbai"
              placeholderTextColor="#AAA"
              maxLength={80}
            />

            <Text style={styles.label}>Amount (Ksh)</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={handleAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor="#AAA"
            />

            <Text style={styles.label}>Deadline</Text>
            {Platform.OS === 'web' ? (
              <TextInput
                style={styles.input}
                value={deadline}
                onChangeText={setDeadline}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#AAA"
                keyboardType="numbers-and-punctuation"
                maxLength={10}
              />
            ) : (
              <Pressable
                style={styles.dateInput}
                onPress={() => setShowDatePicker(true)}
                accessibilityRole="button"
                accessibilityLabel={deadline ? `Deadline ${formatDate(deadline)}` : 'Select a deadline'}>
                <Ionicons name="calendar-outline" size={18} color="#777" />
                <Text style={[styles.dateText, !deadline && styles.datePlaceholder]}>
                  {deadline ? formatDate(deadline) : 'Select a deadline'}
                </Text>
              </Pressable>
            )}

            {Platform.OS === 'web' && deadline.length > 0 && deadline < todayValue && (
              <Text style={styles.error}>Choose today or a later date.</Text>
            )}

            <View style={styles.priorityRow}>
              <View style={styles.priorityCopy}>
                <Text style={styles.label}>Top goal priority</Text>
                <Text style={styles.hint}>Show this goal in Your Top Goals</Text>
              </View>
              <Switch
                value={priority}
                onValueChange={setPriority}
                accessibilityLabel="Show this goal in Your Top Goals"
              />
            </View>

            <Pressable
              style={[styles.saveButton, (!valid || saving) && styles.saveDisabled]}
              disabled={!valid || saving}
              onPress={() => void submit()}>
              <Text style={styles.saveText}>{saving ? 'Saving...' : 'Create Goal'}</Text>
            </Pressable>
          </ScrollView>
        </View>
        <CustomDatePicker
          visible={showDatePicker}
          initialDate={deadline ? dateFromValue(deadline) : null}
          minimumDate={new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())}
          onCancel={() => setShowDatePicker(false)}
          onDone={(date) => {
            setDeadline(dateToValue(date));
            setShowDatePicker(false);
          }}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

function dateFromValue(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function dateToValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDate(value: string): string {
  return dateFromValue(value).toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '88%',
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 24,
  },
  content: { paddingBottom: 8 },
  title: { fontSize: 18, marginBottom: 16 },
  label: { fontSize: 13, color: '#555', marginTop: 12, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#DDD', borderRadius: 10, padding: 10, fontSize: 15 },
  dateInput: {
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
  error: { fontSize: 12, color: '#B42318', marginTop: 4 },
  priorityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  priorityCopy: { flex: 1 },
  hint: { fontSize: 12, color: '#888', marginTop: 2 },
  saveButton: {
    backgroundColor: '#9B4FE0',
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 24,
  },
  saveDisabled: { opacity: 0.5 },
  saveText: { color: '#FFF', fontWeight: '700' },
});
