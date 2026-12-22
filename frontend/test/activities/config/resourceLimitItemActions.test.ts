import { beforeEach, describe, expect, it, vi } from 'vitest';

const { persistResourceLimitItem, removeResourceLimitFromLocal, saveResourceLimitsToLocal } = vi.hoisted(() => ({
  persistResourceLimitItem: vi.fn().mockResolvedValue([]),
  removeResourceLimitFromLocal: vi.fn().mockResolvedValue([]),
  saveResourceLimitsToLocal: vi.fn().mockResolvedValue(true),
}));

vi.mock('@/storage/resourceLimitStorage', () => ({
  persistResourceLimitItem,
  removeResourceLimitFromLocal,
  loadResourceLimitsFromLocal: vi.fn().mockResolvedValue([]),
  saveResourceLimitsToLocal,
}));

import { useFlowStore } from '@/store';
import { K8sNodeData, K8sResourceLimitItem } from '@/types';
import {
  attachResourceLimitLibraryItem,
  createResourceLimitItemId,
  deleteResourceLimitLibraryItem,
  detachResourceLimitItem,
  duplicateResourceLimitLibraryItem,
  registerEmbeddedResourceLimitItems,
  saveResourceLimitItem,
  saveResourceLimitOverride,
} from '@/features/workload/resourceLimitItemActions';
import { resolveResourceLimitItem } from '@/features/workload/resourceLimitItems';

const standard: K8sResourceLimitItem = {
  id: 'rl-1',
  name: 'standard',
  cpuRequest: '250m',
  cpuLimit: '500m',
  memoryRequest: '256Mi',
  memoryLimit: '512Mi',
};

const makeNode = (id: string, itemId?: string) => ({
  id,
  type: 'Deployment',
  position: { x: 0, y: 0 },
  data: { label: id, resourceLimitItemId: itemId } as K8sNodeData,
});

const makeBareNode = (id: string) => ({
  id,
  type: 'Deployment',
  position: { x: 0, y: 0 },
  data: {} as K8sNodeData,
});

const setupStore = () => {
  const addLog = vi.fn();
  useFlowStore.setState({
    nodes: [makeNode('dep-a', 'rl-1'), makeNode('dep-b', 'rl-1')],
    savedResourceLimits: [standard],
    addLog,
  });
  return addLog;
};

describe('resourceLimitItemActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupStore();
  });

  it('propagates library edits to every node using the item', () => {
    saveResourceLimitItem({ ...standard, cpuLimit: '1000m' });

    for (const id of ['dep-a', 'dep-b']) {
      const node = useFlowStore.getState().nodes.find((candidate) => candidate.id === id);
      expect((node?.data as K8sNodeData).cpuLimit).toBe('1000m');
      expect((node?.data as K8sNodeData).resourceLimits?.[0]?.cpuLimit).toBe('1000m');
    }
    expect(persistResourceLimitItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'rl-1' }));
  });

  it('attaches a library item without copying ownership', () => {
    useFlowStore.setState({ nodes: [makeNode('dep-c')], savedResourceLimits: [standard] });
    expect(attachResourceLimitLibraryItem('dep-c', 'rl-1')).toBe(true);

    const data = useFlowStore.getState().nodes[0].data as K8sNodeData;
    expect(data.resourceLimitItemId).toBe('rl-1');
    expect(data.cpuLimit).toBe('500m');
    expect(useFlowStore.getState().savedResourceLimits).toHaveLength(1);
  });

  it('stores only differing values as a node-local override', () => {
    expect(saveResourceLimitOverride('dep-a', 'rl-1', { ...standard, cpuLimit: '800m' })).toBe(true);

    const data = useFlowStore.getState().nodes.find((node) => node.id === 'dep-a')?.data as K8sNodeData;
    expect(data.resourceLimitOverrides).toEqual({ cpuLimit: '800m' });
    expect(resolveResourceLimitItem(standard, data.resourceLimitOverrides)?.cpuLimit).toBe('800m');
    expect(useFlowStore.getState().savedResourceLimits[0].cpuLimit).toBe('500m');
  });

  it('blocks deletion while an item is in use and allows it after detaching', () => {
    const addLog = useFlowStore.getState().addLog;
    expect(deleteResourceLimitLibraryItem('rl-1', 'standard')).toBe(false);
    expect(useFlowStore.getState().savedResourceLimits).toHaveLength(1);
    expect(addLog).toHaveBeenCalledWith('error', expect.stringContaining('In Use'), 'UI');

    detachResourceLimitItem('dep-a', 'rl-1', 'standard');
    expect(deleteResourceLimitLibraryItem('rl-1', 'standard')).toBe(false);

    detachResourceLimitItem('dep-b', 'rl-1', 'standard');
    expect(deleteResourceLimitLibraryItem('rl-1', 'standard')).toBe(true);
    expect(useFlowStore.getState().savedResourceLimits).toHaveLength(0);
    expect(removeResourceLimitFromLocal).toHaveBeenCalledWith('rl-1');
  });

  it('records the canvas profile and target element for the overview table', () => {
    useFlowStore.setState({ currentProject: { id: 1, name: 'Canvas A' } });

    saveResourceLimitItem({ ...standard, profileName: undefined, resourceName: undefined, resourceType: undefined }, 'dep-a');

    const saved = useFlowStore.getState().savedResourceLimits.find((item) => item.id === 'rl-1');
    expect(saved?.profileName).toBe('Canvas A');
    expect(saved?.resourceName).toBe('dep-a');
    expect(saved?.resourceType).toBe('Deployment');
  });

  it('keeps a library item after every node detaches it', () => {
    detachResourceLimitItem('dep-a', 'rl-1', 'standard');
    detachResourceLimitItem('dep-b', 'rl-1', 'standard');

    expect(useFlowStore.getState().savedResourceLimits).toHaveLength(1);
    expect(removeResourceLimitFromLocal).not.toHaveBeenCalled();
  });

  it('registers embedded items from a loaded canvas so they are reusable elsewhere', () => {
    const embedded = { ...standard, id: 'rl-imported', name: 'imported-profile' };
    const nodes = [{ ...makeNode('dep-imported'), data: { label: 'dep-imported', resourceLimits: [embedded] } }];

    expect(registerEmbeddedResourceLimitItems(nodes as any)).toBe(1);
    expect(useFlowStore.getState().savedResourceLimits.map((item) => item.id)).toContain('rl-imported');
    expect(saveResourceLimitsToLocal).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ id: 'rl-imported' })])
    );

    expect(registerEmbeddedResourceLimitItems(nodes as any)).toBe(0);
  });

  it('duplicates an item with a new ID for divergent profiles', () => {
    const copy = duplicateResourceLimitLibraryItem('rl-1');
    expect(copy?.id).not.toBe('rl-1');
    expect(copy?.name).toBe('standard copy');
    expect(useFlowStore.getState().savedResourceLimits).toHaveLength(2);
    expect(persistResourceLimitItem).toHaveBeenCalledWith(expect.objectContaining({ id: copy?.id }));
  });

  it('generates IDs from randomUUID, getRandomValues, and Date.now fallbacks', () => {
    expect(createResourceLimitItemId()).toMatch(/^[0-9a-f-]{20,}$/i);

    try {
      vi.stubGlobal('crypto', { getRandomValues: () => new Uint32Array([12345]) });
      expect(createResourceLimitItemId()).toBe('res-limit-12345');

      vi.stubGlobal('crypto', {});
      expect(createResourceLimitItemId()).toMatch(/^res-limit-\d+$/);

      vi.stubGlobal('crypto', { randomUUID: () => 'uuid-1' });
      expect(createResourceLimitItemId()).toBe('uuid-1');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('handles missing nodes, missing labels, and generated ids while saving', () => {
    // nodeId provided but the node does not exist -> node metadata is skipped.
    saveResourceLimitItem({ ...standard, id: 'rl-missing', name: 'missing-profile', resourceName: 'kept' }, 'ghost');
    expect(useFlowStore.getState().savedResourceLimits.find((item) => item.id === 'rl-missing')?.resourceName).toBe('kept');

    // Item without an id -> a generated id is used.
    saveResourceLimitItem({ name: 'no-id', cpuLimit: '1' } as any);
    expect(useFlowStore.getState().savedResourceLimits.some((item) => item.name === 'no-id' && Boolean(item.id))).toBe(true);

    // Existing node without a label -> the node id is used as the resource name.
    useFlowStore.setState({ nodes: [makeBareNode('dep-bare')], savedResourceLimits: [standard] });
    saveResourceLimitItem({ ...standard, id: 'rl-bare', name: 'bare-profile' }, 'dep-bare');
    expect(useFlowStore.getState().savedResourceLimits.find((item) => item.id === 'rl-bare')?.resourceName).toBe('dep-bare');
  });

  it('handles detach without a node or without an attached item', () => {
    detachResourceLimitItem('ghost', 'rl-1', 'standard');

    useFlowStore.setState({ nodes: [makeBareNode('dep-bare')] });
    detachResourceLimitItem('dep-bare', 'rl-1', 'standard');
    expect(useFlowStore.getState().nodes[0].data).toEqual({});
  });

  it('registers embedded items when the library is undefined', () => {
    const embedded = { ...standard, id: 'rl-undef', name: 'undef' };
    const nodes = [{ ...makeBareNode('dep-u'), data: { resourceLimits: [embedded] } }];
    useFlowStore.setState({ savedResourceLimits: undefined as any, nodes: nodes as any });

    expect(registerEmbeddedResourceLimitItems(nodes as any)).toBe(1);
  });

  it('returns false/null for missing items and nodes', () => {
    useFlowStore.setState({ nodes: [makeBareNode('dep-bare')], savedResourceLimits: [standard] });

    expect(attachResourceLimitLibraryItem('dep-bare', 'missing')).toBe(false);
    expect(duplicateResourceLimitLibraryItem('missing')).toBeNull();
    expect(saveResourceLimitOverride('dep-bare', 'missing', {} as any)).toBe(false);
    expect(saveResourceLimitOverride('ghost', 'rl-1', {} as any)).toBe(false);
    expect(saveResourceLimitOverride('dep-bare', 'rl-1', undefined as any)).toBe(false);

    // Attach to a node without a label and without existing resources.
    expect(attachResourceLimitLibraryItem('dep-bare', 'rl-1')).toBe(true);
  });
});
