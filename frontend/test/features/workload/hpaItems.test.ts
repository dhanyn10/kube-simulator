import { describe, it, expect } from 'vitest';
import { countHpaUsage, mergeEmbeddedHpaItems } from '@/features/workload/hpaItems';

const node = (id: string, data: Record<string, any> = {}) => ({ id, data }) as any;

describe('hpaItems', () => {
  describe('countHpaUsage', () => {
    it('counts nodes whose hpas array contains the id', () => {
      const nodes = [
        node('a', { hpas: [{ id: 'hpa-1' }, { id: 'hpa-2' }] }),
        node('b', { hpas: [{ id: 'hpa-1' }] }),
        node('c', { hpas: 'not-an-array' }),
        node('d', {}),
      ];

      expect(countHpaUsage(nodes, 'hpa-1')).toBe(2);
    });

    it('ignores null profile entries and non-array data', () => {
      const nodes = [node('a', { hpas: [null, undefined, { id: 'hpa-1' }] }), node('b')];
      expect(countHpaUsage(nodes, 'hpa-1')).toBe(1);
      expect(countHpaUsage([node('c', { hpas: null })], 'hpa-1')).toBe(0);
    });
  });

  describe('mergeEmbeddedHpaItems', () => {
    it('adds new profiles and skips ids and names already known', () => {
      const library = [{ id: 'hpa-1', name: 'Existing' }];
      const nodes = [
        node('a', {
          hpas: [
            { id: 'hpa-1', name: 'Duplicate id' },
            { id: 'hpa-2', name: 'Existing' },
            { id: 'hpa-3', name: 'New profile' },
          ],
        }),
      ];

      const result = mergeEmbeddedHpaItems(nodes, library);
      expect(result.added).toEqual([{ id: 'hpa-3', name: 'New profile' }]);
      expect(result.items).toEqual([...library, { id: 'hpa-3', name: 'New profile' }]);
    });

    it('skips profiles with a missing id or name', () => {
      const nodes = [
        node('a', { hpas: [{ name: 'No id' }, { id: 'hpa-x' }, null] }),
      ];

      const result = mergeEmbeddedHpaItems(nodes, []);
      expect(result.added).toEqual([]);
      expect(result.items).toEqual([]);
    });

    it('returns the original library reference when nothing is added', () => {
      const library = [{ id: 'hpa-1', name: 'Existing' }];
      const nodes = [node('a', { hpas: [{ id: 'hpa-1', name: 'Existing' }] }), node('b')];

      const result = mergeEmbeddedHpaItems(nodes, library);
      expect(result.added).toEqual([]);
      expect(result.items).toBe(library);
    });

    it('treats a non-array hpas field as empty', () => {
      const result = mergeEmbeddedHpaItems([node('a', { hpas: 'invalid' })], []);
      expect(result.added).toEqual([]);
    });
  });
});
