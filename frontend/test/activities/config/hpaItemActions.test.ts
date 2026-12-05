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
});
