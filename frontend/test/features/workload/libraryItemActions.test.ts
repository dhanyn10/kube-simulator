import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLibraryItemActions } from '@/features/workload/libraryItemActions';
import { useFlowStore } from '@/store';

describe('libraryItemActions', () => {
  beforeEach(() => {
    useFlowStore.setState({
      nodes: [],
      addLog: vi.fn(),
    });
  });

  it('falls back to an empty library when the adapter returns a falsy library', () => {
    const mergeEmbedded = vi.fn().mockReturnValue({ items: [], added: [] });
    const actions = createLibraryItemActions({
      label: 'HPA',
      idPrefix: 'hpa',
      attachmentKey: 'hpas',
      getLibrary: () => undefined as any,
      setLibrary: vi.fn(),
      addOrUpdate: vi.fn(),
      deleteItem: vi.fn(),
      countUsage: vi.fn().mockReturnValue(0),
      mergeEmbedded,
      persist: vi.fn().mockResolvedValue([]),
      removeFromLocal: vi.fn().mockResolvedValue([]),
      saveAllToLocal: vi.fn().mockResolvedValue(true),
    });

    expect(actions.registerEmbeddedItems([])).toBe(0);
    expect(mergeEmbedded).toHaveBeenCalledWith([], []);
  });
});
