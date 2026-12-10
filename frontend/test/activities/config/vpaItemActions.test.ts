import { beforeEach, describe, expect, it, vi } from 'vitest';

const { persistVpaItem, removeVpaFromLocal, saveVpasToLocal } = vi.hoisted(() => ({
  persistVpaItem: vi.fn().mockResolvedValue([]),
  removeVpaFromLocal: vi.fn().mockResolvedValue([]),
  saveVpasToLocal: vi.fn().mockResolvedValue(true),
}));

vi.mock('@/storage/vpaStorage', () => ({
  persistVpaItem,
  removeVpaFromLocal,
  saveVpasToLocal,
  loadVpasFromLocal: vi.fn().mockResolvedValue([]),
}));

import { useFlowStore } from '@/store';
import { K8sNodeData, K8sVpaItem } from '@/types';
import {
  attachVpaLibraryItem,
  createVpaItemId,
  deleteVpaLibraryItem,
  detachVpaItem,
  duplicateVpaLibraryItem,
  registerEmbeddedVpaItems,
  saveVpaItem,
} from '@/activities/config/vpaItemActions';

const standard: K8sVpaItem = {
  id: 'vpa-1',
  name: 'standard-vpa',
  updateMode: 'Off',
};

const makeNode = (id: string, vpa?: K8sVpaItem) => ({
  id,
  type: 'Deployment',
  position: { x: 0, y: 0 },
  data: { label: id, vpas: vpa ? [vpa] : [] } as K8sNodeData,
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
    savedVpas: [standard],
    addLog,
    currentProject: { id: 1, name: 'Canvas A' },
  });
  return addLog;
};

describe('vpaItemActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupStore();
  });

  it('saves a profile to the library with canvas and target metadata', () => {
    saveVpaItem({ id: 'vpa-1', name: 'standard-vpa', updateMode: 'Auto' }, 'dep-a');

    const saved = useFlowStore.getState().savedVpas.find((item) => item.id === 'vpa-1');
    expect(saved).toEqual(expect.objectContaining({
      profileName: 'Canvas A',
      resourceName: 'dep-a',
      resourceType: 'Deployment',
    }));

    const data = useFlowStore.getState().nodes[0].data as K8sNodeData;
    expect(data.vpas).toHaveLength(1);
    expect(data.vpas?.[0]).toEqual(expect.objectContaining({
      id: 'vpa-1',
      updateMode: 'Auto',
      resourceName: 'dep-a',
    }));
    expect(persistVpaItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'vpa-1' }));
  });

  it('propagates library edits to every node using the profile', () => {
    saveVpaItem({ ...standard, updateMode: 'Recreate' });

    for (const id of ['dep-a', 'dep-b']) {
      const node = useFlowStore.getState().nodes.find((candidate) => candidate.id === id);
      expect((node?.data as K8sNodeData).vpas?.[0]?.updateMode).toBe('Recreate');
    }
    expect(useFlowStore.getState().savedVpas[0].updateMode).toBe('Recreate');
  });

  it('keeps the library item when a node detaches it', () => {
    detachVpaItem('dep-a', 'vpa-1', 'standard-vpa');

    const node = useFlowStore.getState().nodes.find((candidate) => candidate.id === 'dep-a');
    expect((node?.data as K8sNodeData).vpas).toEqual([]);
    expect(useFlowStore.getState().savedVpas).toHaveLength(1);
  });

  it('registers VPA profiles embedded in loaded nodes', () => {
    const embedded: K8sVpaItem = { id: 'vpa-embedded', name: 'embedded-vpa', updateMode: 'Initial' };
    useFlowStore.setState({ savedVpas: [], nodes: [makeNode('dep-c', embedded)] });

    expect(registerEmbeddedVpaItems(useFlowStore.getState().nodes)).toBe(1);
    expect(useFlowStore.getState().savedVpas.map((item) => item.id)).toContain('vpa-embedded');
    expect(saveVpasToLocal).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ id: 'vpa-embedded' })])
    );
  });

  it('refuses to delete a profile that is still attached', () => {
    expect(deleteVpaLibraryItem('vpa-1', 'standard-vpa')).toBe(false);
    expect(useFlowStore.getState().savedVpas).toHaveLength(1);
    expect(removeVpaFromLocal).not.toHaveBeenCalled();
  });

  it('deletes an unattached profile', () => {
    useFlowStore.setState({ nodes: [], savedVpas: [standard] });
    expect(deleteVpaLibraryItem('vpa-1', 'standard-vpa')).toBe(true);
    expect(useFlowStore.getState().savedVpas).toEqual([]);
    expect(removeVpaFromLocal).toHaveBeenCalledWith('vpa-1');
  });

  it('attaches and duplicates a library profile', () => {
    useFlowStore.setState({ nodes: [makeNode('dep-c')], savedVpas: [standard] });

    expect(attachVpaLibraryItem('dep-c', 'vpa-1')).toBe(true);
    expect((useFlowStore.getState().nodes[0].data as K8sNodeData).vpas?.[0]?.id).toBe('vpa-1');

    const copy = duplicateVpaLibraryItem('vpa-1');
    expect(copy?.name).toBe('standard-vpa copy');
    expect(useFlowStore.getState().savedVpas).toHaveLength(2);
  });

  it('generates IDs from randomUUID, getRandomValues, and Date.now fallbacks', () => {
    expect(createVpaItemId()).toMatch(/^[0-9a-f-]{20,}$/i);

    try {
      vi.stubGlobal('crypto', { getRandomValues: () => new Uint32Array([12345]) });
      expect(createVpaItemId()).toBe('vpa-12345');

      vi.stubGlobal('crypto', {});
      expect(createVpaItemId()).toMatch(/^vpa-\d+$/);

      vi.stubGlobal('crypto', { randomUUID: () => 'uuid-1' });
      expect(createVpaItemId()).toBe('uuid-1');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('handles nodes without labels, existing vpas, or generated ids while saving', () => {
    useFlowStore.setState({ nodes: [makeBareNode('dep-bare')], savedVpas: [standard] });

    saveVpaItem({ id: 'vpa-bare', name: 'bare', updateMode: 'Off' }, 'dep-bare');
    const data = useFlowStore.getState().nodes[0].data as K8sNodeData;
    expect(data.vpas).toHaveLength(1);
    expect(data.vpas?.[0]?.resourceName).toBe('dep-bare');

    // Missing node while nodeId provided -> no attach, no throw.
    saveVpaItem({ id: 'vpa-ghost', name: 'ghost', updateMode: 'Off' }, 'ghost');

    // Item without an id -> generated id.
    saveVpaItem({ name: 'no-id', updateMode: 'Off' } as any);
    expect(useFlowStore.getState().savedVpas.some((item) => item.name === 'no-id' && Boolean(item.id))).toBe(true);
  });

  it('detaches from missing nodes, missing vpas, and unchanged lists', () => {
    detachVpaItem('ghost', 'vpa-1', 'standard-vpa');

    useFlowStore.setState({ nodes: [makeBareNode('dep-bare')] });
    detachVpaItem('dep-bare', 'vpa-1', 'standard-vpa');
    expect(useFlowStore.getState().nodes[0].data).toEqual({});

    useFlowStore.setState({ nodes: [makeNode('dep-b', standard)] });
    detachVpaItem('dep-b', 'vpa-other', 'other');
    expect((useFlowStore.getState().nodes[0].data as K8sNodeData).vpas).toHaveLength(1);
  });

  it('returns false/null for missing items and nodes', () => {
    useFlowStore.setState({ nodes: [makeBareNode('dep-bare')], savedVpas: [standard] });

    expect(attachVpaLibraryItem('dep-bare', 'missing')).toBe(false);
    expect(duplicateVpaLibraryItem('missing')).toBeNull();

    expect(attachVpaLibraryItem('dep-bare', 'vpa-1')).toBe(true);
    expect((useFlowStore.getState().nodes[0].data as K8sNodeData).vpas?.[0]?.id).toBe('vpa-1');
  });

  it('updates an existing attached profile in place', () => {
    saveVpaItem({ ...standard, updateMode: 'Auto' }, 'dep-a');
    saveVpaItem({ ...standard, updateMode: 'Recreate' }, 'dep-a');

    const vpas = (useFlowStore.getState().nodes[0].data as K8sNodeData).vpas ?? [];
    expect(vpas).toHaveLength(1);
    expect(vpas[0].updateMode).toBe('Recreate');
  });

  it('updates one of several attached profiles without touching the others', () => {
    const second: K8sVpaItem = { id: 'vpa-2', name: 'second-vpa', updateMode: 'Auto' };
    const multiNode = {
      id: 'dep-multi',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      data: { label: 'dep-multi', vpas: [standard, second] } as K8sNodeData,
    };
    useFlowStore.setState({ nodes: [multiNode], savedVpas: [standard, second] });

    saveVpaItem({ ...standard, updateMode: 'Recreate' }, 'dep-multi');

    const vpas = (useFlowStore.getState().nodes[0].data as K8sNodeData).vpas ?? [];
    expect(vpas).toHaveLength(2);
    expect(vpas[0].updateMode).toBe('Recreate');
    expect(vpas[1].id).toBe('vpa-2');
  });

  it('registers nothing when the library is undefined and nothing is embedded', () => {
    useFlowStore.setState({ savedVpas: undefined as any });
    expect(registerEmbeddedVpaItems([])).toBe(0);
  });
});
