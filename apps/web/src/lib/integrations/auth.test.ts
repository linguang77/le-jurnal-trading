import { describe, expect, it } from 'vitest';
import {
  generateApiKeySalt,
  hashApiKey,
  safeEqualHex,
  verifyApiKeyHash,
  verifyWebhookSecret,
} from './auth';

describe('integration secret handling', () => {
  it('verifies a salted API key hash and rejects a wrong key', () => {
    const key = 'a-very-long-demo-key-123456';
    const salt = generateApiKeySalt();
    const hash = hashApiKey(key, salt);
    expect(verifyApiKeyHash(key, hash, { apiKeySalt: salt })).toBe(true);
    expect(verifyApiKeyHash('wrong-key', hash, { apiKeySalt: salt })).toBe(false);
  });

  it('rejects a hash when the salt is missing or tampered', () => {
    const key = 'another-long-api-key-987654';
    const salt = generateApiKeySalt();
    const hash = hashApiKey(key, salt);
    expect(verifyApiKeyHash(key, hash, {})).toBe(false);
    expect(verifyApiKeyHash(key, hash, { apiKeySalt: 'other-salt' })).toBe(false);
  });

  it('compares digests in constant time and rejects malformed values', () => {
    const a = hashApiKey('key-one', 'salt');
    const b = hashApiKey('key-two', 'salt');
    expect(safeEqualHex(a, a)).toBe(true);
    expect(safeEqualHex(a, b)).toBe(false);
    expect(safeEqualHex('zz', a)).toBe(false);
  });

  it('verifies webhook secrets without exposing their length', () => {
    expect(verifyWebhookSecret('secret-123', 'secret-123')).toBe(true);
    expect(verifyWebhookSecret('secret-124', 'secret-123')).toBe(false);
    expect(verifyWebhookSecret(null, 'secret-123')).toBe(false);
  });
});
