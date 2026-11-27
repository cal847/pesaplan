import { expect, it, jest } from '@jest/globals';

jest.mock('@noble/hashes/pbkdf2.js', () => {
  const mockCrypto = require('crypto');
  const mockBuffer = require('buffer').Buffer;
  return {
    pbkdf2Async: async (
      _hash: unknown,
      password: Uint8Array,
      salt: Uint8Array,
      options: { c: number; dkLen: number }
    ) => new Uint8Array(
      mockCrypto.pbkdf2Sync(
        mockBuffer.from(password),
        mockBuffer.from(salt),
        options.c,
        options.dkLen,
        'sha256'
      )
    ),
  };
});

jest.mock('@noble/hashes/sha2.js', () => ({ sha256: 'sha256' }));

jest.mock('@noble/hashes/utils.js', () => {
  const mockBuffer = require('buffer').Buffer;
  return {
    bytesToHex: (bytes: Uint8Array) => mockBuffer.from(bytes).toString('hex'),
    hexToBytes: (hex: string) => new Uint8Array(mockBuffer.from(hex, 'hex')),
    utf8ToBytes: (text: string) => new Uint8Array(mockBuffer.from(text, 'utf8')),
  };
});

jest.mock('expo-crypto', () => {
  const crypto = require('crypto');
  const buffer = require('buffer').Buffer;

  class Key {
    constructor(readonly mockRaw: Uint8Array) {}
    static async import(mockRaw: Uint8Array) {
      return new Key(mockRaw);
    }
  }

  class SealedData {
    constructor(readonly mockRaw: Uint8Array) {}
    static fromCombined(raw: string) {
      return new SealedData(buffer.from(raw, 'base64'));
    }
    async combined(encoding: string) {
      return buffer.from(this.mockRaw).toString(encoding);
    }
  }

  return {
    AESEncryptionKey: Key,
    AESSealedData: SealedData,
    getRandomBytesAsync: async (length: number) => crypto.randomBytes(length),
    aesEncryptAsync: async (
      mockPlaintext: Uint8Array,
      mockKey: Key,
      mockOptions: { additionalData: Uint8Array }
    ) => {
      const nonce = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', buffer.from(mockKey.mockRaw), nonce);
      cipher.setAAD(buffer.from(mockOptions.additionalData));
      const ciphertext = buffer.concat([cipher.update(buffer.from(mockPlaintext)), cipher.final()]);
      return new SealedData(buffer.concat([nonce, ciphertext, cipher.getAuthTag()]));
    },
    aesDecryptAsync: async (
      mockSealed: SealedData,
      mockKey: Key,
      mockOptions: { additionalData: Uint8Array; output: string }
    ) => {
      const combined = buffer.from(mockSealed.mockRaw);
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        buffer.from(mockKey.mockRaw),
        combined.subarray(0, 12)
      );
      decipher.setAAD(buffer.from(mockOptions.additionalData));
      decipher.setAuthTag(combined.subarray(-16));
      return buffer.concat([
        decipher.update(combined.subarray(12, -16)),
        decipher.final(),
      ]);
    },
  };
});

import {
  backupPassphraseError,
  decryptBackup,
  encryptBackup,
  MIN_BACKUP_PASSPHRASE_LENGTH,
} from './encryption';

const PASSPHRASE = 'correct horse battery staple';

it('encrypts and decrypts a backup with the passphrase', async () => {
  const plaintext = '{"app":"pesabudge","data":{"transactions":[]}}';
  const encrypted = await encryptBackup(plaintext, PASSPHRASE);

  expect(encrypted).not.toContain(plaintext);
  expect(await decryptBackup(encrypted, PASSPHRASE)).toBe(plaintext);
});

it('rejects a wrong passphrase and tampered envelope metadata', async () => {
  const encrypted = await encryptBackup('private backup data', PASSPHRASE);
  await expect(decryptBackup(encrypted, 'another incorrect phrase')).rejects.toThrow(
    'The passphrase is incorrect or the encrypted backup is damaged.'
  );

  const tampered = JSON.parse(encrypted);
  tampered.salt = `${tampered.salt[0] === 'a' ? 'b' : 'a'}${tampered.salt.slice(1)}`;
  await expect(decryptBackup(JSON.stringify(tampered), PASSPHRASE)).rejects.toThrow(
    'The passphrase is incorrect or the encrypted backup is damaged.'
  );
});

it('rejects plaintext backups and too-short passphrases', async () => {
  await expect(decryptBackup('{"app":"pesabudge"}', PASSPHRASE)).rejects.toThrow(
    'This backup is not an encrypted PesaBudge backup.'
  );
  expect(backupPassphraseError('a'.repeat(MIN_BACKUP_PASSPHRASE_LENGTH - 1))).not.toBeNull();
  expect(backupPassphraseError('a'.repeat(MIN_BACKUP_PASSPHRASE_LENGTH))).toBeNull();
  await expect(encryptBackup('private', 'short')).rejects.toThrow(
    `Use a passphrase with at least ${MIN_BACKUP_PASSPHRASE_LENGTH} characters.`
  );
});
