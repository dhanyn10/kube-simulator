import { describe, it, expect } from 'vitest';
import { getSecretNodeItems } from '@/features/canvas/secretNodeHelpers';
import { getSecretNodeWritePatch } from '@/lib/secretNodeData';

describe('getSecretNodeItems', () => {
  const ownEntries = [{ key: 'PASS', value: 'secret123' }];
  const legacyEntries = [{ key: 'ENV', value: 'prod' }];

  it('prefers secretData when it has entries', () => {
    expect(getSecretNodeItems({ secretData: ownEntries, configData: legacyEntries })).toEqual(ownEntries);
  });

  it('falls back to configData for projects saved before secretData existed', () => {
    expect(getSecretNodeItems({ configData: legacyEntries })).toEqual(legacyEntries);
    expect(getSecretNodeItems({ secretData: [], configData: legacyEntries })).toEqual(legacyEntries);
  });

  it('returns an empty list when the node has no entries at all', () => {
    expect(getSecretNodeItems(undefined)).toEqual([]);
    expect(getSecretNodeItems({})).toEqual([]);
    expect(getSecretNodeItems({ configData: undefined })).toEqual([]);
  });

  it('writes canonical secretData and clears the legacy configData fallback', () => {
    expect(getSecretNodeWritePatch(ownEntries)).toEqual({
      secretData: ownEntries,
      configData: undefined,
    });
  });
});
