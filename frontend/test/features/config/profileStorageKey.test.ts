import { describe, expect, it } from 'vitest';
import {
  hasSameProfileStorageKey,
  sanitizeProfileFilename,
} from '@/features/config/profileStorageKey';

describe('profileStorageKey', () => {
  it('falls back to the default profile filename when no safe characters remain', () => {
    expect(sanitizeProfileFilename('!!!@@@')).toBe('profile');
    expect(hasSameProfileStorageKey('!!!', '???')).toBe(true);
  });
});
