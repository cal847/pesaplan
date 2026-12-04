/**
 * This file handles lock/unlock logic, including creating and verifying the secret, tracking failed attempts, and enforcing timeouts.
 */
import * as Crypto from 'expo-crypto';

import { logger } from '@/lib/logging/logger';

import {
  checkSecret,
  DEFAULT_TIMEOUT_SECONDS,
  lockoutSeconds,
  MAX_LOCKOUT_SECONDS,
  RECOVERY_QUESTIONS,
  type RecoveryQuestionId,
  type SecretKind,
  TIMEOUT_OPTIONS,
  triesBeforeLockout,
} from './rules';
import { clearRecord, type LockRecord, readRecord, writeRecord } from './storage';

export type LockConfig = {
  enabled: boolean;
  kind: SecretKind;
  timeoutSec: number;
  biometrics: boolean;
  recoveryQuestionId: RecoveryQuestionId | null;
};

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'wrong'; triesLeft: number }
  | { ok: false; reason: 'locked'; secondsLeft: number }
  | { ok: false; reason: 'not_set' };
type FailedVerifyResult = Exclude<VerifyResult, { ok: true }>;

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

const hash = (secret: string, salt: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${secret}`);

const normalizeAnswer = (answer: string) =>
  answer.trim().normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();

const hashRecoveryAnswer = (answer: string, salt: string) =>
  Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:recovery:${normalizeAnswer(answer)}`
  );

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function waitSeconds(rec: LockRecord, now: number): number {
  const ms = Math.min(rec.lockedUntil - now, MAX_LOCKOUT_SECONDS * 1000);
  return ms > 0 ? Math.ceil(ms / 1000) : 0;
}

async function recordFailure(rec: LockRecord, now: number): Promise<FailedVerifyResult> {
  const failed = rec.failed + 1;
  const lockFor = lockoutSeconds(failed);
  await writeRecord({
    ...rec,
    failed,
    lockedUntil: lockFor > 0 ? now + lockFor * 1000 : 0,
  });

  return lockFor > 0
    ? { ok: false, reason: 'locked', secondsLeft: lockFor }
    : { ok: false, reason: 'wrong', triesLeft: triesBeforeLockout(failed) };
}

export async function getConfig(): Promise<LockConfig> {
  const rec = await readRecord();
  return rec
    ? {
        enabled: true,
        kind: rec.kind,
        timeoutSec: rec.timeoutSec,
        biometrics: rec.biometrics,
        recoveryQuestionId: rec.recovery?.questionId ?? null,
      }
    : {
        enabled: false,
        kind: 'pin',
        timeoutSec: DEFAULT_TIMEOUT_SECONDS,
        biometrics: false,
        recoveryQuestionId: null,
      };
}

/**
 * Sets or replaces the secret, keeping the other settings. When replacing, the caller
 * must have verified the old one first.
 */
export async function createSecret(
  kind: SecretKind,
  secret: string,
  recovery?: { questionId: RecoveryQuestionId; answer: string }
): Promise<'ok' | 'invalid' | 'weak'> {
  const check = checkSecret(kind, secret);
  if (check !== 'ok') return check;

  if (
    recovery &&
    (!RECOVERY_QUESTIONS.some((question) => question.id === recovery.questionId) ||
      normalizeAnswer(recovery.answer).length === 0)
  ) {
    return 'invalid';
  }

  const prev = await readRecord();
  const salt = toHex(Crypto.getRandomBytes(16));
  let recoveryRecord = prev?.recovery;
  if (recovery) {
    const recoverySalt = toHex(Crypto.getRandomBytes(16));
    recoveryRecord = {
      questionId: recovery.questionId,
      salt: recoverySalt,
      hash: await hashRecoveryAnswer(recovery.answer, recoverySalt),
    };
  }

  await writeRecord({
    kind,
    salt,
    hash: await hash(secret, salt),
    timeoutSec: prev?.timeoutSec ?? DEFAULT_TIMEOUT_SECONDS,
    biometrics: prev?.biometrics ?? false,
    failed: 0,
    lockedUntil: 0,
    ...(recoveryRecord ? { recovery: recoveryRecord } : {}),
  });
  logger.info('lock.secret.created', { operation: kind, enabled: true });
  return 'ok';
}

export async function setRecoveryAnswer(
  questionId: RecoveryQuestionId,
  answer: string
): Promise<'ok' | 'missing' | 'invalid'> {
  if (
    !RECOVERY_QUESTIONS.some((question) => question.id === questionId) ||
    normalizeAnswer(answer).length === 0
  ) {
    logger.warn('lock.recovery.answer.update_rejected', { reason: 'invalid' });
    return 'invalid';
  }

  const rec = await readRecord();
  if (!rec) {
    logger.warn('lock.recovery.answer.update_rejected', { reason: 'lock_not_configured' });
    return 'missing';
  }

  const salt = toHex(Crypto.getRandomBytes(16));
  await writeRecord({
    ...rec,
    recovery: {
      questionId,
      salt,
      hash: await hashRecoveryAnswer(answer, salt),
    },
  });
  logger.info('lock.recovery_answer.updated');
  return 'ok';
}

export async function verifySecret(secret: string, now = Date.now()): Promise<VerifyResult> {
  const rec = await readRecord();
  if (!rec) {
    logger.warn('lock.secret.verification_unavailable', { reason: 'not_set' });
    return { ok: false, reason: 'not_set' };
  }

  const wait = waitSeconds(rec, now);
  if (wait > 0) {
    logger.warn('lock.secret.verification_blocked', { lockoutSeconds: wait });
    return { ok: false, reason: 'locked', secondsLeft: wait };
  }

  const matches =
    checkSecret(rec.kind, secret) !== 'invalid' && safeEqual(await hash(secret, rec.salt), rec.hash);

  if (matches) {
    if (rec.failed || rec.lockedUntil) await writeRecord({ ...rec, failed: 0, lockedUntil: 0 });
    logger.info('lock.secret.verification_succeeded');
    return { ok: true };
  }

  const result = await recordFailure(rec, now);
  logger.warn('lock.secret.verification_failed', {
    attemptsRemaining: result.reason === 'wrong' ? result.triesLeft : 0,
  });
  if (result.reason === 'locked') {
    logger.warn('lock.secret.lockout_started', { lockoutSeconds: result.secondsLeft });
  }
  return result;
}

export async function verifyRecoveryAnswer(
  answer: string,
  now = Date.now()
): Promise<VerifyResult> {
  const rec = await readRecord();
  if (!rec?.recovery) {
    logger.warn('lock.recovery.verification_unavailable', { reason: 'not_set' });
    return { ok: false, reason: 'not_set' };
  }

  const wait = waitSeconds(rec, now);
  if (wait > 0) {
    logger.warn('lock.recovery.verification_blocked', { lockoutSeconds: wait });
    return { ok: false, reason: 'locked', secondsLeft: wait };
  }

  const matches = safeEqual(
    await hashRecoveryAnswer(answer, rec.recovery.salt),
    rec.recovery.hash
  );

  if (matches) {
    if (rec.failed || rec.lockedUntil) await writeRecord({ ...rec, failed: 0, lockedUntil: 0 });
    logger.info('lock.recovery.verification_succeeded');
    return { ok: true };
  }

  const result = await recordFailure(rec, now);
  logger.warn('lock.recovery.verification_failed', {
    attemptsRemaining: result.reason === 'wrong' ? result.triesLeft : 0,
  });
  if (result.reason === 'locked') {
    logger.warn('lock.recovery.lockout_started', { lockoutSeconds: result.secondsLeft });
  }
  return result;
}

/** Turns the lock off, but only for someone who knows the secret. */
export async function disableLock(secret: string, now = Date.now()): Promise<VerifyResult> {
  const result = await verifySecret(secret, now);
  if (result.ok) {
    await clearRecord();
    logger.info('lock.disabled', { enabled: false });
  }
  return result;
}

export async function lockoutRemaining(now = Date.now()): Promise<number> {
  const rec = await readRecord();
  return rec ? waitSeconds(rec, now) : 0;
}

export async function setTimeoutSec(seconds: number): Promise<void> {
  if (!TIMEOUT_OPTIONS.some((o) => o.seconds === seconds)) return;
  const rec = await readRecord();
  if (rec) {
    await writeRecord({ ...rec, timeoutSec: seconds });
    logger.info('lock.timeout.changed');
  }
}

export async function setBiometrics(enabled: boolean): Promise<void> {
  const rec = await readRecord();
  if (rec) {
    await writeRecord({ ...rec, biometrics: enabled });
    logger.info('lock.biometrics.changed', { enabled });
  }
}

/** A successful biometric unlock also clears the failed-attempt count. */
export async function recordBiometricSuccess(): Promise<void> {
  const rec = await readRecord();
  if (rec && (rec.failed || rec.lockedUntil)) {
    await writeRecord({ ...rec, failed: 0, lockedUntil: 0 });
  }
  logger.info('lock.biometric_unlock.succeeded');
}
