import { describe, expect, it } from 'vitest';
import { normalizeRulePreferences, TRADING_RULE_TEMPLATES } from './rules';

describe('normalizeRulePreferences', () => {
  it('keeps only known template ids and non-empty custom rules', () => {
    const validId = TRADING_RULE_TEMPLATES[0]?.id ?? 'risk-max-2';
    const result = normalizeRulePreferences({
      selectedRuleIds: [validId, 'unknown-rule', 42],
      customRules: ['  Aturan saya  ', '', 7],
    });
    expect(result.selectedRuleIds).toEqual([validId]);
    expect(result.customRules).toEqual(['Aturan saya']);
  });

  it('returns empty defaults for invalid payloads', () => {
    expect(normalizeRulePreferences(null)).toEqual({ selectedRuleIds: [], customRules: [] });
    expect(normalizeRulePreferences('oops')).toEqual({ selectedRuleIds: [], customRules: [] });
  });
});
