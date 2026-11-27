import {
  AESEncryptionKey,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
  getRandomBytesAsync,
} from 'expo-crypto';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

import { BackupError } from './errors';
import { BACKUP_APP } from './format';

const ENVELOPE_VERSION = 1;
const KDF = 'PBKDF2-HMAC-SHA256';
const CIPHER = 'AES-256-GCM';
const PBKDF2_ITERATIONS = 600_000;
const SALT_LENGTH = 16;
const KEY_LENGTH = 32;

export const MIN_BACKUP_PASSPHRASE_LENGTH = 12;

type EncryptedBackupEnvelope = {
  app: typeof BACKUP_APP;
  encrypted: true;
  encryptionVersion: typeof ENVELOPE_VERSION;
  kdf: typeof KDF;
  iterations: typeof PBKDF2_ITERATIONS;
  cipher: typeof CIPHER;
  salt: string;
  ciphertext: string;
};

export function backupPassphraseError(passphrase: string): string | null {
  if ([...passphrase].length < MIN_BACKUP_PASSPHRASE_LENGTH) {
    return `Use a passphrase with at least ${MIN_BACKUP_PASSPHRASE_LENGTH} characters.`;
  }
  return null;
}

function validatePassphrase(passphrase: string) {
  const error = backupPassphraseError(passphrase);
  if (error) throw new BackupError(error, 'invalid_backup');
}

function aad(salt: string) {
  return utf8ToBytes(
    `${BACKUP_APP}:${ENVELOPE_VERSION}:${KDF}:${PBKDF2_ITERATIONS}:${CIPHER}:${salt}`
  );
}

async function deriveKey(passphrase: string, salt: Uint8Array) {
  const keyBytes = await pbkdf2Async(sha256, utf8ToBytes(passphrase), salt, {
    c: PBKDF2_ITERATIONS,
    dkLen: KEY_LENGTH,
  });
  return AESEncryptionKey.import(keyBytes);
}

function parseEnvelope(text: string): EncryptedBackupEnvelope {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new BackupError('This is not a valid encrypted backup.', 'invalid_backup');
  }

  if (typeof value !== 'object' || value === null) {
    throw new BackupError('This is not a valid encrypted backup.', 'invalid_backup');
  }

  const envelope = value as Record<string, unknown>;
  if (envelope.app !== BACKUP_APP || envelope.encrypted !== true) {
    throw new BackupError('This backup is not an encrypted PesaBudge backup.', 'invalid_backup');
  }
  if (
    typeof envelope.encryptionVersion === 'number' &&
    envelope.encryptionVersion > ENVELOPE_VERSION
  ) {
    throw new BackupError('This backup uses a newer encryption format. Update the app to restore it.', 'too_new');
  }

  if (
    envelope.encryptionVersion !== ENVELOPE_VERSION ||
    envelope.kdf !== KDF ||
    envelope.iterations !== PBKDF2_ITERATIONS ||
    envelope.cipher !== CIPHER ||
    typeof envelope.salt !== 'string' ||
    !/^[0-9a-f]{32}$/i.test(envelope.salt) ||
    typeof envelope.ciphertext !== 'string' ||
    !envelope.ciphertext
  ) {
    throw new BackupError('This backup uses an unsupported or damaged encryption format.', 'invalid_backup');
  }

  return {
    app: BACKUP_APP,
    encrypted: true,
    encryptionVersion: ENVELOPE_VERSION,
    kdf: KDF,
    iterations: PBKDF2_ITERATIONS,
    cipher: CIPHER,
    salt: envelope.salt,
    ciphertext: envelope.ciphertext,
  };
}

export async function encryptBackup(plaintext: string, passphrase: string): Promise<string> {
  validatePassphrase(passphrase);
  const salt = await getRandomBytesAsync(SALT_LENGTH);
  const saltHex = bytesToHex(salt);
  const key = await deriveKey(passphrase, salt);
  const sealed = await aesEncryptAsync(utf8ToBytes(plaintext), key, {
    additionalData: aad(saltHex),
  });
  const envelope: EncryptedBackupEnvelope = {
    app: BACKUP_APP,
    encrypted: true,
    encryptionVersion: ENVELOPE_VERSION,
    kdf: KDF,
    iterations: PBKDF2_ITERATIONS,
    cipher: CIPHER,
    salt: saltHex,
    ciphertext: await sealed.combined('base64'),
  };
  return JSON.stringify(envelope);
}

export async function decryptBackup(text: string, passphrase: string): Promise<string> {
  validatePassphrase(passphrase);
  const envelope = parseEnvelope(text);

  let salt: Uint8Array;
  try {
    salt = hexToBytes(envelope.salt);
  } catch {
    throw new BackupError('This backup has an invalid encryption salt.', 'invalid_backup');
  }

  const key = await deriveKey(passphrase, salt);
  try {
    const sealed = AESSealedData.fromCombined(envelope.ciphertext);
    const plaintext = await aesDecryptAsync(sealed, key, {
      output: 'bytes',
      additionalData: aad(envelope.salt),
    });
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new BackupError('The passphrase is incorrect or the encrypted backup is damaged.', 'invalid_backup');
  }
}
