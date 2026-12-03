/**
 * Scans the inbox for new M-Pesa messages. `force` rescans everything. Safe to call often.
 */

import { Alert, PermissionsAndroid, Platform, ToastAndroid } from 'react-native';

import { getDb } from '@/lib/db/database';
import { errorName, logger } from '@/lib/logging/logger';
import { upsertSims } from '@/lib/db/sims';
import { checkBudgetThresholds } from '@/lib/notifications/budget-alerts';
import { saveParsedMany } from '@/lib/db/transactions';
import { useDataStore } from '@/stores/data-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useTransactionImportStore } from '@/stores/transaction-import-store';

import { countInbox, readInbox, smsInboxAvailable } from '../../../modules/sms-reader';
import { toCandidates } from './inbox';

const activity = { restoring: false };

const DAY = 86_400_000;
const BATCH = 1000;

let running = false;
let lastRun = 0;

type SmsPermissionResult =
  | typeof PermissionsAndroid.RESULTS.GRANTED
  | typeof PermissionsAndroid.RESULTS.DENIED
  | typeof PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
  | 'cancelled';

export async function ensurePermission(
  { manualRetry = false }: { manualRetry?: boolean } = {}
): Promise<SmsPermissionResult> {
  const permission = PermissionsAndroid.PERMISSIONS.READ_SMS;

  if (await PermissionsAndroid.check(permission)) {
    return PermissionsAndroid.RESULTS.GRANTED;
  }

  const { smsPromptShown, setSmsPromptShown } = useSettingsStore.getState();

  if (smsPromptShown && !manualRetry) {
    return PermissionsAndroid.RESULTS.DENIED;
  }

  if (!smsPromptShown) {
    setSmsPromptShown(true);
  }

  if (!manualRetry) {
    const proceed = await new Promise<boolean>((resolve) =>
      Alert.alert(
        'Import M-Pesa messages?',
        'PesaBudge can read the M-Pesa messages on this phone to record your transactions automatically. Only messages from M-PESA are used, and the messages themselves are not stored or sent anywhere.',
        [
          { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Continue', onPress: () => resolve(true) },
        ],
        { cancelable: false }
      )
    );

    if (!proceed) return 'cancelled';
  }

  return PermissionsAndroid.request(permission, {
    title: 'Allow SMS access',
    message: 'PesaBudge reads M-Pesa messages to import transactions automatically.',
    buttonPositive: 'Continue',
    buttonNegative: 'Not now',
  });
}

async function scan(
  sinceMs: number,
  onProgress?: (total: number, imported: number) => void
) {
  const db = await getDb();
  const total = { saved: 0, duplicates: 0, unreadable: 0, newest: 0 };
  let since = sinceMs;
  let afterId = 0;
  let processed = 0;
  const inboxTotal = onProgress ? await countInbox(sinceMs) : 0;
  onProgress?.(inboxTotal, processed);
  if (onProgress) {
    logger.debug('sms.scan.progress', { totalCount: inboxTotal, processedCount: processed });
  }

  for (;;) {
    const rows = await readInbox(since, afterId, BATCH);
    if (rows.length === 0) break;

    const { candidates, sims, unreadable, newest } = toCandidates(rows);
    await upsertSims(db, sims);
    const parsedItems = candidates.map(({ parsed, simKey }) => ({
      ...parsed,
      simKey,
    }));

    const { saved, duplicates } = await saveParsedMany(db, parsedItems);

    total.saved += saved;
    total.duplicates += duplicates;
    total.unreadable += unreadable;
    total.newest = Math.max(total.newest, newest);
    processed += rows.length;
    onProgress?.(inboxTotal, processed);
    if (onProgress) {
      logger.debug('sms.scan.progress', { totalCount: inboxTotal, processedCount: processed });
    }

    if (rows.length < BATCH) break;
    const lastRow = rows[rows.length - 1];
    if (
      lastRow.date < since ||
      (lastRow.date === since && lastRow.id <= afterId)
    ) break;
    since = lastRow.date;
    afterId = lastRow.id;
  }
  return total;
}

/** Scans the inbox for new M-Pesa messages. `force` rescans everything. Safe to call often. */
export async function runSmsImport({
  force = false,
  background = false,
}: { force?: boolean; background?: boolean } = {}): Promise<void> {
  if (Platform.OS !== 'android') {
    logger.debug('sms.scan.skipped', { reason: 'unsupported_platform' });
    return;
  }
  if (running || activity.restoring) {
    logger.debug('sms.scan.skipped', { reason: running ? 'already_running' : 'restore_in_progress' });
    return;
  }
  if (!smsInboxAvailable) {
    logger.warn('sms.inbox.unavailable');
    return;
  }
  if (!force && Date.now() - lastRun < 60_000) {
    logger.debug('sms.scan.skipped', { reason: 'cooldown' });
    return;
  }

  running = true;
  const startedAt = Date.now();
  const settings = useSettingsStore.getState();
  const showProgress = !background && (force || settings.smsScannedUntil === 0);
  const importStore = useTransactionImportStore.getState();
  if (showProgress) importStore.start();
  logger.info('sms.scan.started', { force, background });
  try {
    const permissionResult = background
      ? (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS)
          ? PermissionsAndroid.RESULTS.GRANTED
          : PermissionsAndroid.RESULTS.DENIED)
      : await ensurePermission();
    if (permissionResult !== PermissionsAndroid.RESULTS.GRANTED) {
      logger.warn('sms.scan.permission_denied', { background });
      if (showProgress) importStore.dismiss();
      return;
    }

    const since = force ? 0 : Math.max(0, settings.smsScannedUntil - DAY); // 24h overlap, see above
    const result = await scan(
      since,
      showProgress
        ? (total, imported) => {
            importStore.setTotal(total);
            importStore.setProgress(imported);
          }
        : undefined
    );

    // saved only after the database write succeeded, so a crash can't lose messages
    settings.setSmsScannedUntil(Math.max(settings.smsScannedUntil, result.newest));
    lastRun = Date.now();
    if (showProgress) importStore.complete();

    if (result.saved > 0) {
      useDataStore.getState().bump();

      if (!background) {
        ToastAndroid.show(
          `Imported ${result.saved} new transaction${result.saved === 1 ? '' : 's'}`,
          ToastAndroid.SHORT
        );
      }
    } else if (force && !background) {
      ToastAndroid.show('No new transactions found', ToastAndroid.SHORT);
    }

    try {
      await checkBudgetThresholds(await getDb());
    } catch (error) {
      logger.error('sms.budget_alert_check.failed', { errorName: errorName(error) });
    }
    const durationMs = Date.now() - startedAt;
    logger.info('sms.scan.completed', {
      savedCount: result.saved,
      duplicateCount: result.duplicates,
      unreadableCount: result.unreadable,
      durationMs,
      background,
    });
    logger.slow('sms.scan', durationMs);
  } catch (e) {
    logger.error('sms.scan.failed', { errorName: errorName(e), background });
    if (showProgress) importStore.fail();
    if (background) throw e;
  } finally {
    running = false;
  }
}