import { describe, expect, it } from 'vitest';
import { sanitizeConfigKey } from '@/lib/configKey';

describe('sanitizeConfigKey', () => {
  it('normalizes invalid characters and collapses repeated underscores', () => {
    expect(sanitizeConfigKey('  my key!!  ')).toBe('my_key_');
    expect(sanitizeConfigKey('db.host-name_1')).toBe('db.host-name_1');
    expect(sanitizeConfigKey('   ')).toBe('');
    expect(sanitizeConfigKey('')).toBe('');
  });
});
