// frontend/src/lib/backup/service.ts
import { getDb } from '@/lib/db/database';
import { errorName, logger } from '@/lib/logging/logger';
import { syncBillReminders } from '@/lib/notifications/bill-reminders';
import { useDataStore } from '@/stores/data-store';
import { useSettingsStore } from '@/stores/settings-store';

import { deleteFile, downloadBackup, listBackups, TokenSource, uploadBackup } from './drive';
import {
  backupsToPrune,
  CancelToken,
  encryptedBackupFileName,
  isEncryptedBackup,
  // isLegacyBackup,
} from './drive-helpers';
import { decryptBackup, encryptBackup } from './encryption';
import { BackupError, toBackupError } from './errors';
import { BackupData, BackupSettings, parseBackup, serializeBackup } from './format';
import { pickGoogleAccount, refreshGoogleToken } from './google-auth';
import { readTables, schemaVersion, writeTables } from './snapshot';

export type BackupStep = 'signing_in' | 'collecting' | 'encrypting' | 'uploading' | 'tidying' | 'done';
export type RestoreStep =
  | 'signing_in'
  | 'finding'
  | 'downloading'
  | 'decrypting'
  | 'validating'
  | 'restoring'
  | 'done';
export type Progress<S> = {
  step: S;
  percent: number;
  email: string | null;
  indeterminate?: boolean;
};

export type BackupResult = {
  at: number;
  email: string | null;
  transactions: number;
  budgetItems: number;
  sizeBytes: number;
  // legacyCleanupFailed: boolean;
};
export type RestoreResult = { backupAt: number; email: string | null; transactions: number; budgetItems: number };

let busy = false;

const activity = { restoring: false }

function tokenSource(initial: string): TokenSource {
  let current = initial;
  return {
    get: async () => current,
    refresh: async () => (current = await refreshGoogleToken(current)),
  };
}

function readSettings(): BackupSettings {
  const s = useSettingsStore.getState();
  return {
    themePreference: s.themePreference,
    spendingLimitCents: s.spendingLimitCents,
    spendingPeriod: s.spendingPeriod,
    spendingAlertPeriod: s.spendingAlertPeriod,
  };
}

const throwIfCancelled = (cancel: CancelToken) => {
  if (cancel.cancelled) throw new BackupError('Cancelled', 'cancelled');
};

function reportProgress<S extends BackupStep | RestoreStep>(
  operation: 'backup' | 'restore',
  onProgress: (progress: Progress<S>) => void
): (progress: Progress<S>) => void {
  let lastStep: S | null = null;
  let lastMilestone = 0;
  return (progress) => {
    if (progress.step !== lastStep) {
      logger.info(`${operation}.stage.started`, {
        step: progress.step,
        percent: progress.percent,
        indeterminate: progress.indeterminate ?? false,
      });
      lastStep = progress.step;
    }

    const milestone = Math.floor(progress.percent / 25) * 25;
    if (!progress.indeterminate && milestone >= 25 && milestone > lastMilestone) {
      logger.debug(`${operation}.progress`, { milestone });
      lastMilestone = milestone;
    }
    onProgress(progress);
  };
}

function logOperationFailure(operation: 'backup' | 'restore', error: unknown): BackupError {
  const backupError = toBackupError(error);
  const fields = { errorCode: backupError.kind, errorName: errorName(error) };
  if (backupError.kind === 'cancelled') {
    logger.info(`${operation}.cancelled`, fields);
  } else {
    logger.error(`${operation}.failed`, fields);
  }
  return backupError;
}

export async function runBackup(
  passphrase: string,
  onProgress: (p: Progress<BackupStep>) => void,
  cancel: CancelToken
): Promise<BackupResult> {
  if (busy) {
    logger.warn('backup.operation.rejected', { reason: 'another_operation_running' });
    throw new BackupError('A backup or restore is already running.', 'unknown');
  }
  busy = true;
  const startedAt = Date.now();
  const progress = reportProgress('backup', onProgress);
  logger.info('backup.operation.started');
  try {
    progress({ step: 'signing_in', percent: 2, email: null, indeterminate: true });
    const session = await pickGoogleAccount(); // Google's account picker appears here
    const { email } = session;
    const tokens = tokenSource(session.accessToken);
    throwIfCancelled(cancel);

    progress({ step: 'collecting', percent: 10, email, indeterminate: true });
    const db = await getDb();
    const tables = await readTables(db, (f) => progress({ step: 'collecting', percent: 10 + f * 15, email }));
    progress({ step: 'collecting', percent: 25, email });
    const data: BackupData = { ...tables, settings: readSettings() };
    progress({ step: 'encrypting', percent: 27, email, indeterminate: true });
    const text = await serializeBackup(data, await schemaVersion(db));
    const encryptedText = await encryptBackup(text, passphrase);
    throwIfCancelled(cancel);

    progress({ step: 'uploading', percent: 30, email, indeterminate: true });
    await uploadBackup(
      tokens, encryptedBackupFileName(), encryptedText,
      (f) => progress({ step: 'uploading', percent: 30 + f * 60, email }),
      cancel
    );

    progress({ step: 'tidying', percent: 92, email, indeterminate: true });
    // let legacyCleanupFailed = false;
    let files: Awaited<ReturnType<typeof listBackups>> | null = null;
    // try {
    files = await listBackups(tokens);
    // } catch (error) {
    //   legacyCleanupFailed = true;
    //   console.warn('Could not list old plaintext Google backups for cleanup', error);
    // }

    // if (files) {
    //   for (const old of files.filter(isLegacyBackup)) {
    //     try {
    //       await deleteFile(tokens, old.id);
    //     } catch (error) {
    //       legacyCleanupFailed = true;
    //       console.warn('Could not delete an old plaintext Google backup', error);
    //     }
    //   }

    try {
      for (const old of backupsToPrune(files.filter(isEncryptedBackup))) {
        await deleteFile(tokens, old.id);
      }
    } catch (error) {
      logger.warn('backup.pruning.failed', { errorName: errorName(error) });
    }

    const at = Date.now();
    useSettingsStore.getState().setLastBackup(at, email);
    progress({ step: 'done', percent: 100, email });
    const durationMs = Date.now() - startedAt;
    logger.info('backup.operation.completed', {
      transactionCount: data.transactions.length,
      budgetItemCount: data.budgetItems.length,
      durationMs,
    });
    logger.slow('backup.operation', durationMs);
    return {
      at,
      email,
      transactions: data.transactions.length,
      budgetItems: data.budgetItems.length,
      sizeBytes: encryptedText.length,
      // legacyCleanupFailed,
    };
  } catch (e) {
    throw logOperationFailure('backup', e);
  } finally {
    busy = false;
  }
}

export async function runRestore(
  passphrase: string,
  onProgress: (p: Progress<RestoreStep>) => void,
  cancel: CancelToken
): Promise<RestoreResult> {
  if (busy) {
    logger.warn('restore.operation.rejected', { reason: 'another_operation_running' });
    throw new BackupError('A backup or restore is already running.', 'unknown');
  }
  busy = true;
  const startedAt = Date.now();
  const progress = reportProgress('restore', onProgress);
  logger.info('restore.operation.started');
  try {
    progress({ step: 'signing_in', percent: 2, email: null, indeterminate: true });
    const session = await pickGoogleAccount();
    const { email } = session;
    const tokens = tokenSource(session.accessToken);
    throwIfCancelled(cancel);

    progress({ step: 'finding', percent: 10, email, indeterminate: true });
    const backups = await listBackups(tokens);
    logger.info('restore.backups.found', { backupCount: backups.length });
    const newest = backups[0];
    if (!newest) throw new BackupError('There is no PesaBudge backup in this Google account.', 'not_found');
    throwIfCancelled(cancel);

    progress({ step: 'downloading', percent: 25, email, indeterminate: true });
    const encryptedText = await downloadBackup(
      tokens,
      newest.id,
      (fraction) => progress({ step: 'downloading', percent: 25 + fraction * 15, email }),
      cancel
    );
    throwIfCancelled(cancel);
    progress({ step: 'decrypting', percent: 42, email, indeterminate: true });
    const text = await decryptBackup(encryptedText, passphrase);
    throwIfCancelled(cancel);
    progress({ step: 'validating', percent: 43, email, indeterminate: true });
    const db = await getDb();
    const parsed = await parseBackup(text, await schemaVersion(db));
    if (!parsed.ok) {
      throw parsed.reason === 'too_new'
        ? new BackupError('This backup was made by a newer version of PesaBudge. Update the app and try again.', 'too_new')
        : new BackupError(
            parsed.reason === 'corrupt' ? 'The backup file is damaged, so it cannot be restored.' : "That file isn't a valid PesaBudge backup.",
            'invalid_backup'
          );
    }
    throwIfCancelled(cancel); // the last point where stopping is possible

    const { data, createdAt } = parsed.file;
    progress({ step: 'restoring', percent: 45, email, indeterminate: true });
    activity.restoring = true;
    try {
      await writeTables(db, data, (f) => progress({ step: 'restoring', percent: 45 + f * 50, email }));
    } finally {
      activity.restoring = false;
    }
    void syncBillReminders(db).catch((error) =>
      logger.error('restore.bill_reminder_sync.failed', {
        errorName: errorName(error),
      })
    );

    const store = useSettingsStore.getState();
    store.setThemePreference(data.settings.themePreference);
    store.setSpendingLimitCents(data.settings.spendingLimitCents);
    store.setSpendingPeriod(data.settings.spendingPeriod);
    store.setSpendingAlertPeriod(data.settings.spendingAlertPeriod ?? null);
    store.setActiveSim(null);
    store.setSmsScannedUntil(0); // so the next inbox scan re-reads the messages on this phone
    store.setLastBackup(createdAt, email);
    useDataStore.getState().bump();

    progress({ step: 'done', percent: 100, email });
    const durationMs = Date.now() - startedAt;
    logger.info('restore.operation.completed', {
      transactionCount: data.transactions.length,
      budgetItemCount: data.budgetItems.length,
      goalCount: data.goals.length,
      durationMs,
    });
    logger.slow('restore.operation', durationMs);
    return { backupAt: createdAt, email, transactions: data.transactions.length, budgetItems: data.budgetItems.length };
  } catch (e) {
    throw logOperationFailure('restore', e);
  } finally {
    busy = false;
  }
}