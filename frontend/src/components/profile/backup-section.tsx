import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Ionicons } from '@expo/vector-icons';
import { CancelToken } from '@/lib/backup/drive-helpers';
import { BackupError } from '@/lib/backup/errors';
import { runBackup, runRestore, type BackupStep, type RestoreStep } from '@/lib/backup/service';
import { useSettingsStore } from '@/stores/settings-store';

const COLORS = {
  text: '#07022A',
  subtext: '#666666',
  accent: '#3F2FD6',
  accentSoft: '#EEEBFF',
  success: '#1FA64A',
  error: '#B42318',
};

type Operation = 'backup' | 'restore';
type Job = {
  operation: Operation;
  step: BackupStep | RestoreStep;
  percent: number;
};

const STEP_TEXT: Record<BackupStep | RestoreStep, string> = {
  signing_in: 'Connecting to Google…',
  collecting: 'Preparing backup…',
  uploading: 'Uploading backup…',
  tidying: 'Cleaning up old backups…',
  finding: 'Finding latest backup…',
  downloading: 'Downloading backup…',
  restoring: 'Restoring data…',
  done: 'Complete',
};

export function BackupSection() {
  const [job, setJob] = useState<Job | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const cancelToken = useRef<CancelToken | null>(null);
  const lastBackupAt = useSettingsStore((state) => state.lastBackupAt);
  const lastBackupEmail = useSettingsStore((state) => state.lastBackupEmail);

  async function backup() {
    if (cancelToken.current) return;

    const cancel = new CancelToken();
    cancelToken.current = cancel;
    setFeedback(null);
    setJob({ operation: 'backup', step: 'signing_in', percent: 0 });

    try {
      const result = await runBackup(
        ({ step, percent }) => setJob({ operation: 'backup', step, percent }),
        cancel
      );
      setFeedback({
        kind: 'success',
        text: `Google backup complete: ${result.transactions} transactions and ${result.budgetItems} budget items.`,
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

  async function restore() {
    if (cancelToken.current) return;

    const cancel = new CancelToken();
    cancelToken.current = cancel;
    setFeedback(null);
    setJob({ operation: 'restore', step: 'signing_in', percent: 0 });

    try {
      const result = await runRestore(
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
        { text: 'Restore', style: 'destructive', onPress: () => void restore() },
      ]
    );
  }

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        disabled={job !== null}
        onPress={() => void backup()}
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
        <Text style={[styles.status, feedback.kind === 'error' ? styles.error : styles.success]}>
          {feedback.text}
        </Text>
      )}
      <Text style={styles.hint}>
        Restore replaces local data. Backups are stored in Google Drive’s private app folder.
      </Text>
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
  error: {
    color: COLORS.error,
  },
  hint: {
    fontSize: 11,
    color: COLORS.subtext,
  },
});
