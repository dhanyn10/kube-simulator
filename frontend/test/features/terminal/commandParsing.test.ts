import { describe, it, expect } from 'vitest';
import {
  splitWhitespace,
  isAllowedChars,
  isUnsignedInteger,
  parseKindSlashName,
  startsWithKeyword,
} from '@/features/terminal/commands/commandParsing';

describe('commandParsing edge branches', () => {
  it('splits whitespace and handles empty or repeated separators', () => {
    expect(splitWhitespace('')).toEqual([]);
    expect(splitWhitespace('   \t\n')).toEqual([]);
    expect(splitWhitespace('  kubectl\tget\n pods  ')).toEqual(['kubectl', 'get', 'pods']);
    expect(splitWhitespace('kubectl  get')).toEqual(['kubectl', 'get']);
  });

  it('validates allowed characters and rejects empty or disallowed values', () => {
    expect(isAllowedChars('', '-')).toBe(false);
    expect(isAllowedChars('Pod-1', '-')).toBe(true);
    expect(isAllowedChars('pod$', '-')).toBe(false);
  });

  it('validates unsigned integers and rejects empty or non-digit values', () => {
    expect(isUnsignedInteger('')).toBe(false);
    expect(isUnsignedInteger('123')).toBe(true);
    expect(isUnsignedInteger('12a')).toBe(false);
  });

  it('parses kind/name tokens and rejects malformed or unsupported characters', () => {
    expect(parseKindSlashName('POD/web')).toEqual({ kind: 'pod', name: 'web' });
    expect(parseKindSlashName('noslash')).toBeNull();
    expect(parseKindSlashName('/name')).toBeNull();
    expect(parseKindSlashName('pod/')).toBeNull();
    expect(parseKindSlashName('pod/name/extra')).toBeNull();
    expect(parseKindSlashName('bad!/name')).toBeNull();
    expect(parseKindSlashName('pod/bad!')).toBeNull();
  });

  it('checks keyword prefixes case-insensitively', () => {
    expect(startsWithKeyword(['KUBECTL', 'scale'], ['kubectl', 'scale'])).toBe(true);
    expect(startsWithKeyword(['kubectl'], ['kubectl'])).toBe(true);
  });
});
