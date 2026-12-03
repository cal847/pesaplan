import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { Text } from '@/components/app-text';
import { CancelToken } from '@/lib/backup/drive-helpers';
import { backupPassphraseError } from '@/lib/backup/encryption';
import { BackupError } from '@/lib/backup/errors';
import { runBackup, runRestore, type BackupStep, type RestoreStep } from '@/lib/backup/service';
import { useSettingsStore } from '@/stores/settings-store';
import { Ionicons } from '@expo/vector-icons';

const COLORS = {
  text: '#07022A',
  subtext: '#666666',
  accent: '#3F2FD6',
  accentSoft: '#EEEBFF',
  success: '#1FA64A',
  error: '#B42318',
};

type Operation = 'backup' | 'restore';
type PassphraseOperation = 'backup' | 'restore';
type Job = {
  operation: Operation;
  step: BackupStep | RestoreStep;
  percent: number;
};

const STEP_TEXT: Record<BackupStep | RestoreStep, string> = {
  signing_in: 'Connecting to Google…',
  collecting: 'Preparing backup…',
  encrypting: 'Encrypting backup…',
  uploading: 'Uploading backup…',
  tidying: 'Cleaning up old backups…',
  finding: 'Finding latest backup…',
  downloading: 'Downloading backup…',
  decrypting: 'Decrypting backup…',
  validating: 'Validating backup…',
  restoring: 'Restoring data…',
  done: 'Complete',
};

export function BackupSection() {
  const [job, setJob] = useState<Job | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'warning' | 'error'; text: string } | null>(null);
  const [passphraseOperation, setPassphraseOperation] = useState<PassphraseOperation | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [passphraseError, setPassphraseError] = useState<string | null>(null);
  const cancelToken = useRef<CancelToken | null>(null);
  const lastBackupAt = useSettingsStore((state) => state.lastBackupAt);
  const lastBackupEmail = useSettingsStore((state) => state.lastBackupEmail);

  async function backup(secret: string) {
    if (cancelToken.current) return;

    const cancel = new CancelToken();
    cancelToken.current = cancel;
    setFeedback(null);
    setJob({ operation: 'backup', step: 'signing_in', percent: 0 });

    try {
      const result = await runBackup(
        secret,
        ({ step, percent }) => setJob({ operation: 'backup', step, percent }),
        cancel
      );
      setFeedback({
        kind: 'success',
        text: `Encrypted Google backup complete: ${result.transactions} transactions and ${result.budgetItems} budget items.`,
      });
    } catch (error) {
      console.warn('Google backup failed', error);
      setFeedback({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Google backup failed. Please try again.',
      });
    } finally {
      if (cancelToken.current === cancel) {
        cancelToken.current = null;
        setJob(null);
      }
    }
  }

  async function restore(secret: string) {
    if (cancelToken.current) return;

    const cancel = new CancelToken();
    cancelToken.current = cancel;
    setFeedback(null);
    setJob({ operation: 'restore', step: 'signing_in', percent: 0 });

    try {
      const result = await runRestore(
        secret,
        ({ step, percent }) => setJob({ operation: 'restore', step, percent }),
        cancel
      );
      setFeedback({
        kind: 'success',
        text: `Google backup restored: ${result.transactions} transactions and ${result.budgetItems} budget items.`,
      });
    } catch (error) {
      console.warn('Google restore failed', error);
      setFeedback({
        kind: 'error',
        text: error instanceof BackupError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Google restore failed. Please try again.',
      });
    } finally {
      if (cancelToken.current === cancel) {
        cancelToken.current = null;
        setJob(null);
      }
    }
  }

  function confirmRestore() {
    if (job) return;
    Alert.alert(
      'Restore Google backup?',
      'This replaces the transactions, budgets, and goals on this phone with the latest Google Drive backup.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restore', style: 'destructive', onPress: () => openPassphraseDialog('restore') },
      ]
    );
  }

  function openPassphraseDialog(operation: PassphraseOperation) {
    setPassphrase('');
    setConfirmPassphrase('');
    setPassphraseError(null);
    setPassphraseOperation(operation);
  }

  function closePassphraseDialog() {
    setPassphraseOperation(null);
    setPassphrase('');
    setConfirmPassphrase('');
    setPassphraseError(null);
  }

  function submitPassphrase() {
    const error = backupPassphraseError(passphrase);
    if (error) {
      setPassphraseError(error);
      return;
    }
    if (passphraseOperation === 'backup' && passphrase !== confirmPassphrase) {
      setPassphraseError('The passphrases do not match.');
      return;
    }

    const operation = passphraseOperation;
    const secret = passphrase;
    closePassphraseDialog();
    if (operation === 'backup') void backup(secret);
    if (operation === 'restore') void restore(secret);
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        disabled={job !== null}
        onPress={() => openPassphraseDialog('backup')}
        style={[styles.option, job !== null && styles.disabled]}
      >
        <Ionicons name="logo-google" size={18} color={COLORS.accent} />
        <Text style={styles.optionLabel}>Back up to Google</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        disabled={job !== null}
        onPress={confirmRestore}
        style={[styles.option, styles.restore, job !== null && styles.disabled]}
      >
        <Ionicons name="cloud-download-outline" size={18} color={COLORS.accent} />
        <Text style={styles.optionLabel}>Restore from Google</Text>
      </Pressable>

      {job && (
        <View style={styles.job}>
          <ActivityIndicator size="small" color={COLORS.accent} />
          <View style={styles.jobText}>
            <Text style={styles.status}>
              {job.operation === 'backup' ? 'Backing up' : 'Restoring'} · {STEP_TEXT[job.step]}
            </Text>
            <Text style={styles.status}>{Math.round(job.percent)}%</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => cancelToken.current?.cancel()}>
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        </View>
      )}

      {lastBackupAt !== null && (
        <Text style={styles.status}>
          Last backup · {new Date(lastBackupAt).toLocaleString('en-KE')}
          {lastBackupEmail ? ` · ${lastBackupEmail}` : ''}
        </Text>
      )}

      {feedback && (
        <Text style={[
          styles.status,
          feedback.kind === 'error' ? styles.error : feedback.kind === 'warning' ? styles.warning : styles.success,
        ]}>
          {feedback.text}
        </Text>
      )}
      <Text style={styles.hint}>
        Backups are encrypted on this device before upload. Restore replaces local data. Your passphrase cannot be recovered.
      </Text>

      <Modal
        visible={passphraseOperation !== null}
        transparent
        animationType="fade"
        onRequestClose={closePassphraseDialog}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>
              {passphraseOperation === 'backup' ? 'Encrypt your backup' : 'Unlock your backup'}
            </Text>
            <Text style={styles.dialogHint}>
              {passphraseOperation === 'backup'
                ? 'This passphrase encrypts the backup before it leaves your phone. You will need it to restore; it cannot be reset.'
                : 'Enter the same passphrase used when this backup was created. It is not stored in Google Drive.'}
            </Text>
            <TextInput
              accessibilityLabel="Backup passphrase"
              autoCapitalize="none"
              underlineColorAndroid="transparent"
              autoCorrect={false}
              onChangeText={(value) => {
                setPassphrase(value);
                setPassphraseError(null);
              }}
              placeholder="Passphrase (12 characters minimum)"
              placeholderTextColor={COLORS.subtext}
              secureTextEntry
              style={styles.passphraseInput}
              value={passphrase}
            />
            {passphraseOperation === 'backup' && (
              <TextInput
                accessibilityLabel="Confirm backup passphrase"
                autoCapitalize="none"
                underlineColorAndroid="transparent"
                autoCorrect={false}
                onChangeText={(value) => {
                  setConfirmPassphrase(value);
                  setPassphraseError(null);
                }}
                placeholder="Confirm passphrase"
                placeholderTextColor={COLORS.subtext}
                secureTextEntry
                style={styles.passphraseInput}
                value={confirmPassphrase}
              />
            )}
            {passphraseError && <Text style={styles.error}>{passphraseError}</Text>}
            <View style={styles.dialogActions}>
              <Pressable accessibilityRole="button" onPress={closePassphraseDialog} style={styles.dialogCancel}>
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={submitPassphrase} style={styles.dialogSubmit}>
                <Text style={styles.dialogSubmitText}>
                  {passphraseOperation === 'backup' ? 'Encrypt & upload' : 'Decrypt & restore'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.accentSoft,
  },
  restore: {
    backgroundColor: '#F6F5FA',
  },
  disabled: {
    opacity: 0.45,
  },
  optionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  job: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
  },
  jobText: {
    flex: 1,
  },
  status: {
    fontSize: 12,
    marginTop: 2,
    color: COLORS.subtext,
  },
  cancel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.accent,
    padding: 6,
  },
  success: {
    color: COLORS.success,
  },
  warning: {
    color: '#9A6700',
  },
  error: {
    color: COLORS.error,
  },
  hint: {
    fontSize: 11,
    color: COLORS.subtext,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  dialog: {
    gap: 12,
    padding: 20,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  dialogHint: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.subtext,
  },
  passphraseInput: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#D8D6E4',
    borderRadius: 10,
    color: COLORS.text,
    backgroundColor: '#ffffff'
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  dialogCancel: {
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dialogCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.subtext,
  },
  dialogSubmit: {
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
  },
  dialogSubmitText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
