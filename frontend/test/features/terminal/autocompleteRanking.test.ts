import { describe, it, expect } from 'vitest';
import { selectRankedSuggestions } from '@/features/terminal/autocomplete/ranking';

describe('selectRankedSuggestions', () => {
  it('handles an empty query and empty candidate list', () => {
    expect(selectRankedSuggestions([], '')).toEqual([]);
  });

  it('ranks word-prefix sequences when the query has repeated spaces', () => {
    const candidates = [
      { value: 'kubectl get pods', label: 'kubectl get pods', category: 'Command' as const },
    ];

    const result = selectRankedSuggestions(candidates, 'kubectl   get');
    expect(result).toHaveLength(1);
    expect(result[0].value).toBe('kubectl get pods');
  });

  it('ranks matches on a trailing token inside another word', () => {
    const candidates = [
      { value: 'forget', label: 'zzz', category: 'Command' as const },
    ];

    const result = selectRankedSuggestions(candidates, 'kubectl get');
    expect(result).toHaveLength(1);
    expect(result[0].value).toBe('forget');
  });

  it('keeps suggestions whose value matches when the label does not', () => {
    const candidates = [
      { value: 'kubectl get', label: 'zzz', category: 'Command' as const },
    ];

    const result = selectRankedSuggestions(candidates, 'kubectl get');
    expect(result).toHaveLength(1);
    expect(result[0].value).toBe('kubectl get');
  });
});
