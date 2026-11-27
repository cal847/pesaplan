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
import { DropdownPicker } from '@/components/shared/dropdown-picker';
import type { SpendingAlertPeriod } from '@/lib/period';
import { centsToPlain, kshToCents } from '@/lib/sms/money';

type Props = {
  visible: boolean;
  currentLimitCents: number | null;
  currentPeriod: SpendingAlertPeriod | null;
  onClose: () => void;
  onSave: (valueCents: number, period: SpendingAlertPeriod | null) => void;
};

const ALERT_PERIODS = ['No alerts', 'Daily', 'Weekly', 'Monthly'];

function isAlertPeriod(value: string): value is SpendingAlertPeriod {
  return value === 'Daily' || value === 'Weekly' || value === 'Monthly';
}

export function EditLimitModal({
  visible,
  currentLimitCents,
  currentPeriod,
  onClose,
  onSave,
}: Props) {
  const [text, setText] = useState('');
  const [period, setPeriod] = useState<SpendingAlertPeriod | null>(currentPeriod);

  useEffect(() => {
    if (visible) {
      setText(currentLimitCents === null ? '' : centsToPlain(currentLimitCents));
      setPeriod(currentPeriod);
    }
  }, [visible, currentLimitCents, currentPeriod]);

  const valueCents = kshToCents(text);
  const valid = Number.isSafeInteger(valueCents) && valueCents > 0;

  function handleChange(raw: string) {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const dot = cleaned.indexOf('.');
    if (dot === -1) return setText(cleaned);
    const whole = cleaned.slice(0, dot);
    const decimals = cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    setText(`${whole}.${decimals}`);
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
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
            <Text variant="heading" style={styles.title}>Spending Limit</Text>
            <Text style={styles.subtitle}>Choose an optional period for spending alerts.</Text>

            <View style={styles.inputRow}>
              <Text style={styles.prefix}>KSh</Text>
              <TextInput
                style={styles.input}
                value={text}
                onChangeText={handleChange}
                keyboardType="decimal-pad"
                autoFocus
                placeholder="0.00"
                placeholderTextColor="#AAA"
              />
            </View>

            <Text style={styles.label}>Alert period</Text>
            <DropdownPicker
              label="Alert period"
              options={ALERT_PERIODS}
              selected={period ?? 'No alerts'}
              onSelect={(value) => setPeriod(isAlertPeriod(value) ? value : null)}
              containerStyle={styles.periodPicker}
              triggerTextStyle={styles.periodPickerText}
            />

            <Pressable
              style={[styles.saveButton, !valid && styles.saveDisabled]}
              disabled={!valid}
              onPress={() => {
                onSave(valueCents, period);
                onClose();
              }}>
              <Text style={styles.saveText}>Save</Text>
            </Pressable>
          </ScrollView>
        </View>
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
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    backgroundColor: '#FFF',
    borderRadius: 24,
  },
  content: {
    padding: 24,
  },
  title: {
    fontSize: 15,
    marginBottom: 10,
  },
  subtitle: { fontSize: 13, color: '#888', marginTop: 4, marginBottom: 20 },
  label: { fontSize: 13, color: '#888', marginTop: 18, marginBottom: 8 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  periodPicker: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: 'space-between',
  },
  periodPickerText: { fontSize: 15, color: '#1A1A1A', fontStyle: 'normal' },
  prefix: { fontSize: 16, fontWeight: '700', color: '#3F2FD6', marginRight: 8 },
  input: { flex: 1, fontSize: 18, fontWeight: '700', paddingVertical: 12, color: '#1A1A1A' },
  saveButton: {
    backgroundColor: '#3F2FD6',
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 24,
  },
  saveDisabled: { opacity: 0.4 },
  saveText: { color: '#FFF', fontWeight: '700' },
});