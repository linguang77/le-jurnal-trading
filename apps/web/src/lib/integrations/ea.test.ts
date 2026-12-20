import { describe, expect, it } from 'vitest';
import { prefillEaSource } from './ea';

const source = `input string InpApiBaseUrl      = "https://api.example.com"; // API
input string InpApiKey          = "";                        // SECRET
input string InpAccountLabel    = "MT4 Account";             // label
input bool   InpDryRun          = true;                      // dry run`;

describe('prefillEaSource', () => {
  it('writes the real origin, key and label into the EA defaults', () => {
    const result = prefillEaSource(source, 'http://127.0.0.1:3000', 'secret-key-123', 'MT4 Utama');
    expect(result).toContain('InpApiBaseUrl      = "http://127.0.0.1:3000"');
    expect(result).toContain('InpApiKey          = "secret-key-123"');
    expect(result).toContain('InpAccountLabel    = "MT4 Utama"');
    expect(result).toContain('InpDryRun          = true');
    expect(result).not.toContain('api.example.com');
  });

  it('does not invent values when the EA source has no matching inputs', () => {
    expect(prefillEaSource('// no inputs', 'x', 'y', 'z')).toBe('// no inputs');
  });
});
