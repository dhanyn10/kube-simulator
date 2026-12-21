import { describe, expect, it } from 'vitest';
import { countVpaUsage, mergeEmbeddedVpaItems } from '@/features/workload/vpaItems';

describe('vpaItems', () => {
  it('returns the library unchanged when nothing new is embedded', () => {
    const library = [{ id: 'vpa-1', name: 'lib-vpa', updateMode: 'Off' }] as any;

    const result = mergeEmbeddedVpaItems([], library);
    expect(result.added).toEqual([]);
    expect(result.items).toBe(library);
  });

  it('skips missing ids/names, duplicates, and merges the genuinely new profile', () => {
    const library = [
      { id: 'dup-id', name: 'lib-one', updateMode: 'Off' },
      { id: 'other', name: 'dup-name', updateMode: 'Off' },
    ];
    const nodes = [
      {
        id: 'dep-1',
        type: 'Deployment',
        data: {
          vpas: [
            null,
            { id: '', name: 'missing-id' },
            { id: 'missing-name', name: '' },
            { id: 'dup-id', name: 'brand-new-name' },
            { id: 'new-by-name', name: 'dup-name' },
            { id: 'new-id', name: 'new-name', updateMode: 'Auto' },
          ],
        },
      },
    ];

    const result = mergeEmbeddedVpaItems(nodes as any, library as any);
    expect(result.added).toHaveLength(1);
    expect(result.added[0].id).toBe('new-id');
    expect(result.items).toHaveLength(3);
  });

  it('ignores nodes without a vpas array', () => {
    const result = mergeEmbeddedVpaItems([{ data: {} }, null] as any, []);
    expect(result.added).toEqual([]);
  });

  it('counts node usages only when the vpas array contains the profile', () => {
    const nodes = [
      { data: { vpas: [{ id: 'vpa-1' }] } },
      { data: {} },
    ] as any;

    expect(countVpaUsage(nodes, 'vpa-1')).toBe(1);
    expect(countVpaUsage(nodes, 'missing')).toBe(0);
  });
});
