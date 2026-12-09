import { beforeEach, describe, expect, it, vi } from 'vitest';

const { persistHpaItem, removeHpaFromLocal, saveHpasToLocal } = vi.hoisted(() => ({
  persistHpaItem: vi.fn().mockResolvedValue([]),
  removeHpaFromLocal: vi.fn().mockResolvedValue([]),
  saveHpasToLocal: vi.fn().mockResolvedValue(true),
}));

vi.mock('@/storage/hpaStorage', () => ({
  persistHpaItem,
  removeHpaFromLocal,
  saveHpasToLocal,
  loadHpasFromLocal: vi.fn().mockResolvedValue([]),
}));

import { useFlowStore } from '@/store';
import { K8sHpaItem, K8sNodeData } from '@/types';
import {
  attachHpaLibraryItem,
  createHpaItemId,
  deleteHpaLibraryItem,
  detachHpaItem,
  duplicateHpaLibraryItem,
  registerEmbeddedHpaItems,
  saveHpaItem,
} from '@/activities/config/hpaItemActions';

const standard: K8sHpaItem = {
  id: 'hpa-1',
  name: 'standard-hpa',
  minReplicas: 2,
  maxReplicas: 10,
  targetCPU: 80,
};

const makeNode = (id: string, hpa?: K8sHpaItem) => ({
  id,
  type: 'Deployment',
  position: { x: 0, y: 0 },
  data: { label: id, hpas: hpa ? [hpa] : [] } as K8sNodeData,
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
    nodes: [makeNode('dep-a', standard), makeNode('dep-b', standard)],
    savedHpas: [standard],
    addLog,
    currentProject: { id: 1, name: 'Canvas A' },
  });
  return addLog;
};

describe('hpaItemActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupStore();
  });

  it('saves a profile to the library with canvas and target metadata', () => {
    saveHpaItem({ id: 'hpa-1', name: 'standard-hpa', minReplicas: 1, maxReplicas: 5, targetCPU: 60 }, 'dep-a');

    const saved = useFlowStore.getState().savedHpas.find((item) => item.id === 'hpa-1');
    expect(saved).toEqual(expect.objectContaining({
      profileName: 'Canvas A',
      resourceName: 'dep-a',
      resourceType: 'Deployment',
    }));

    const data = useFlowStore.getState().nodes[0].data as K8sNodeData;
    expect(data.hpas).toHaveLength(1);
    expect(data.hpas?.[0]).toEqual(expect.objectContaining({
      id: 'hpa-1',
      maxReplicas: 5,
      resourceName: 'dep-a',
    }));
    expect(persistHpaItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'hpa-1' }));
  });

  it('propagates library edits to every node using the profile', () => {
    saveHpaItem({ ...standard, maxReplicas: 25 });

    for (const id of ['dep-a', 'dep-b']) {
      const node = useFlowStore.getState().nodes.find((candidate) => candidate.id === id);
      expect((node?.data as K8sNodeData).hpas?.[0]?.maxReplicas).toBe(25);
    }
    expect(useFlowStore.getState().savedHpas[0].maxReplicas).toBe(25);
  });

  it('keeps the library item when a node detaches it', () => {
    detachHpaItem('dep-a', 'hpa-1', 'standard-hpa');

    const node = useFlowStore.getState().nodes.find((candidate) => candidate.id === 'dep-a');
    expect((node?.data as K8sNodeData).hpas).toEqual([]);
    expect(useFlowStore.getState().savedHpas).toHaveLength(1);
  });

  it('registers HPA profiles embedded in loaded nodes', () => {
    const embedded: K8sHpaItem = { id: 'hpa-embedded', name: 'embedded-hpa', minReplicas: 1, maxReplicas: 4, targetCPU: 70 };
    useFlowStore.setState({ savedHpas: [], nodes: [makeNode('dep-c', embedded)] });

    expect(registerEmbeddedHpaItems(useFlowStore.getState().nodes)).toBe(1);
    expect(useFlowStore.getState().savedHpas.map((item) => item.id)).toContain('hpa-embedded');
    expect(saveHpasToLocal).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'hpa-embedded' })]));
  });

  it('refuses to delete a profile that is still attached', () => {
    expect(deleteHpaLibraryItem('hpa-1', 'standard-hpa')).toBe(false);
    expect(useFlowStore.getState().savedHpas).toHaveLength(1);
    expect(removeHpaFromLocal).not.toHaveBeenCalled();
  });

  it('deletes an unattached profile', () => {
    useFlowStore.setState({ nodes: [], savedHpas: [standard] });
    expect(deleteHpaLibraryItem('hpa-1', 'standard-hpa')).toBe(true);
    expect(useFlowStore.getState().savedHpas).toEqual([]);
    expect(removeHpaFromLocal).toHaveBeenCalledWith('hpa-1');
  });

  it('attaches and duplicates a library profile', () => {
    useFlowStore.setState({ nodes: [makeNode('dep-c')], savedHpas: [standard] });

    expect(attachHpaLibraryItem('dep-c', 'hpa-1')).toBe(true);
    expect((useFlowStore.getState().nodes[0].data as K8sNodeData).hpas?.[0]?.id).toBe('hpa-1');

    const copy = duplicateHpaLibraryItem('hpa-1');
    expect(copy?.name).toBe('standard-hpa copy');
    expect(useFlowStore.getState().savedHpas).toHaveLength(2);
  });

  it('generates IDs from randomUUID, getRandomValues, and Date.now fallbacks', () => {
    expect(createHpaItemId()).toMatch(/^[0-9a-f-]{20,}$/i);

    try {
      vi.stubGlobal('crypto', { getRandomValues: () => new Uint32Array([54321]) });
      expect(createHpaItemId()).toBe('hpa-54321');

      vi.stubGlobal('crypto', {});
      expect(createHpaItemId()).toMatch(/^hpa-\d+$/);

      vi.stubGlobal('crypto', { randomUUID: () => 'uuid-2' });
      expect(createHpaItemId()).toBe('uuid-2');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('appends new profiles and updates an existing profile in a multi-HPA node', () => {
    useFlowStore.setState({ nodes: [makeNode('dep-a', standard)], savedHpas: [standard] });

    // New profile id -> appended instead of mapped.
    saveHpaItem({ id: 'hpa-2', name: 'second', minReplicas: 1, maxReplicas: 3, targetCPU: 50 }, 'dep-a');
    expect((useFlowStore.getState().nodes[0].data as K8sNodeData).hpas).toHaveLength(2);

    // Existing profile -> replaced in place while the other profile is preserved.
    saveHpaItem({ ...standard, maxReplicas: 42 }, 'dep-a');
    const hpas = (useFlowStore.getState().nodes[0].data as K8sNodeData).hpas ?? [];
    expect(hpas).toHaveLength(2);
    expect(hpas[0]).toEqual(expect.objectContaining({ id: 'hpa-1', maxReplicas: 42 }));
    expect(hpas[1].id).toBe('hpa-2');
  });

  it('handles nodes without labels, existing hpas, or generated ids while saving', () => {
    useFlowStore.setState({ nodes: [makeBareNode('dep-bare')], savedHpas: [standard] });

    // Bare node -> node id used for metadata/log, missing hpas treated as [].
    saveHpaItem({ id: 'hpa-bare', name: 'bare', minReplicas: 1, maxReplicas: 2, targetCPU: 60 }, 'dep-bare');
    const data = useFlowStore.getState().nodes[0].data as K8sNodeData;
    expect(data.hpas).toHaveLength(1);
    expect(data.hpas?.[0]?.resourceName).toBe('dep-bare');

    // Missing node while nodeId provided -> no attach, no throw.
    saveHpaItem({ id: 'hpa-ghost', name: 'ghost', minReplicas: 1, maxReplicas: 2, targetCPU: 60 }, 'ghost');

    // Item without an id -> generated id.
    saveHpaItem({ name: 'no-id', minReplicas: 1, maxReplicas: 2, targetCPU: 60 } as any);
    expect(useFlowStore.getState().savedHpas.some((item) => item.name === 'no-id' && Boolean(item.id))).toBe(true);
  });

  it('detaches from missing nodes, missing hpas, and unchanged lists', () => {
    detachHpaItem('ghost', 'hpa-1', 'standard-hpa');

    // Node without hpas -> treated as empty and left untouched.
    useFlowStore.setState({ nodes: [makeBareNode('dep-bare')] });
    detachHpaItem('dep-bare', 'hpa-1', 'standard-hpa');
    expect(useFlowStore.getState().nodes[0].data).toEqual({});

    // Node with hpas but not the requested one -> no update.
    useFlowStore.setState({ nodes: [makeNode('dep-b', standard)] });
    detachHpaItem('dep-b', 'hpa-other', 'other');
    expect((useFlowStore.getState().nodes[0].data as K8sNodeData).hpas).toHaveLength(1);
  });

  it('registers no items when the library is undefined and nothing is embedded', () => {
    useFlowStore.setState({ savedHpas: undefined as any });
    expect(registerEmbeddedHpaItems([])).toBe(0);
  });

  it('returns false/null for missing items and nodes', () => {
    useFlowStore.setState({ nodes: [makeBareNode('dep-bare')], savedHpas: [standard] });

    expect(attachHpaLibraryItem('dep-bare', 'missing')).toBe(false);
    expect(duplicateHpaLibraryItem('missing')).toBeNull();

    // Attach to a node without a label or existing hpas.
    expect(attachHpaLibraryItem('dep-bare', 'hpa-1')).toBe(true);
    expect((useFlowStore.getState().nodes[0].data as K8sNodeData).hpas?.[0]?.id).toBe('hpa-1');
  });
});
