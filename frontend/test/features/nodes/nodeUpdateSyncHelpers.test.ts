import { describe, it, expect, vi } from 'vitest';
import type { Node } from '@xyflow/react';
import type { FlowState } from '@/store/types';
import { syncUpdatedNode } from '@/features/nodes/nodeUpdateSyncHelpers';

describe('syncUpdatedNode', () => {
  it('returns nodes unchanged when the controller parent is missing during pod parent sync', () => {
    const rsNode = {
      id: 'rs1',
      type: 'ReplicaSet',
      position: { x: 0, y: 0 },
      data: { label: 'my-rs', replicas: 2 },
    } as Node;
    const originalPod = {
      id: 'p1',
      type: 'Pod',
      parentId: 'rs1',
      position: { x: 20, y: 10 },
      data: { label: 'my-rs-pod', type: 'Pod', replicas: 2 },
    } as Node;

    let parentIdReads = 0;
    const dynamicPod: any = {
      ...originalPod,
      get parentId() {
        return parentIdReads++ < 4 ? 'rs1' : 'missing-parent';
      },
    };
    const get = vi.fn(() => ({} as FlowState));

    const result = syncUpdatedNode('p1', dynamicPod, dynamicPod.data, originalPod, {}, [rsNode, originalPod], get);

    expect(result).toHaveLength(2);
    expect(result.find((n) => n.id === 'rs1')).toBe(rsNode);
    expect(get).not.toHaveBeenCalled();
  });
});
