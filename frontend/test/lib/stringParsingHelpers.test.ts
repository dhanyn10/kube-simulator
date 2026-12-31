import { describe, it, expect } from 'vitest';
import {
  stripVersionPrefix,
  stripTrailingNumberSuffix,
  stripPodHashSuffix,
  replaceWhitespaceWithDash,
  splitTokens,
  escapeRegExpMeta,
} from '@/lib/stringParsingHelpers';

describe('stringParsingHelpers', () => {
  describe('stripVersionPrefix', () => {
    it('removes a leading v or V', () => {
      expect(stripVersionPrefix('v1.2.3')).toBe('1.2.3');
      expect(stripVersionPrefix('V1.2.3')).toBe('1.2.3');
    });

    it('keeps version strings without a prefix', () => {
      expect(stripVersionPrefix('1.2.3')).toBe('1.2.3');
    });
  });

  describe('stripTrailingNumberSuffix', () => {
    it('strips a trailing -<digits> segment', () => {
      expect(stripTrailingNumberSuffix('web-1234')).toBe('web');
      expect(stripTrailingNumberSuffix('web')).toBe('web');
    });

    it('keeps strings whose trailing segment is not all digits', () => {
      expect(stripTrailingNumberSuffix('web-abc')).toBe('web-abc');
      expect(stripTrailingNumberSuffix('web-')).toBe('web-');
    });
  });

  describe('stripPodHashSuffix', () => {
    it('strips trailing 5-character hash segments', () => {
      expect(stripPodHashSuffix('myapp-k98za')).toBe('myapp');
      expect(stripPodHashSuffix('myapp-k98za-abcde')).toBe('myapp');
    });

    it('keeps labels with shorter trailing segments', () => {
      expect(stripPodHashSuffix('myapp-k98z-m1aa')).toBe('myapp-k98z-m1aa');
    });

    it('keeps labels whose 5-character trailing segment has disallowed characters', () => {
      expect(stripPodHashSuffix('myapp-ab!de')).toBe('myapp-ab!de');
      expect(stripPodHashSuffix('myapp-ABCDE')).toBe('myapp-ABCDE');
    });
  });

  describe('replaceWhitespaceWithDash', () => {
    it('replaces whitespace runs with a dash', () => {
      expect(replaceWhitespaceWithDash('my profile')).toBe('my-profile');
      expect(replaceWhitespaceWithDash('a  b')).toBe('a-b');
    });
  });

  describe('splitTokens', () => {
    it('splits on any whitespace and drops empty tokens', () => {
      expect(splitTokens('kubectl get pods -n x')).toEqual(['kubectl', 'get', 'pods', '-n', 'x']);
      expect(splitTokens(' a  b ')).toEqual(['a', 'b']);
    });
  });

  describe('escapeRegExpMeta', () => {
    it('escapes regex metacharacters', () => {
      expect(escapeRegExpMeta('a.b*c')).toBe('a\\.b\\*c');
    });

    it('keeps ordinary characters untouched', () => {
      expect(escapeRegExpMeta('abc')).toBe('abc');
    });
  });

  it('handles empty input and all supported whitespace characters', () => {
    expect(replaceWhitespaceWithDash('a\tb\nc\rd')).toBe('a-b-c-d');
    expect(splitTokens('\ta\nb\r c')).toEqual(['a', 'b', 'c']);
    expect(stripTrailingNumberSuffix('')).toBe('');
    expect(stripPodHashSuffix('')).toBe('');
    expect(escapeRegExpMeta('')).toBe('');
  });
});
