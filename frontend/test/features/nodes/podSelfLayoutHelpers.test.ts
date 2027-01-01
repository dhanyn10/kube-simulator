import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { Node } from '@xyflow/react';
import { useFlowStore } from '@/store';
import {
  getPodEffectiveBounds,
  isPodOverlappingWithSibling,
  checkPodOverlapWithSiblings,
  autoAdjustWorkloadPodLayout,
  findOverlappingWorkloadParentIds,
  useCanvasPodOverlapAutoCorrection,
  usePodOverlapAutoCorrection,
} from '@/features/nodes/podSelfLayoutHelpers';

describe('podSelfLayoutHelpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFlowStore.setState({
      nodes: [],
      edges: [],
      draggedNodeId: null,
    });
  });

  describe('getPodEffectiveBounds', () => {
    it('returns bounding box with width and height from node properties', () => {
      const pod: Node = {
        id: 'p1',
        type: 'Pod',
        position: { x: 50, y: 70 },
        width: 180,
        height: 120,
        data: {},
      };
      const bounds = getPodEffectiveBounds(pod);
      expect(bounds).toEqual({ x: 50, y: 70, width: 180, height: 120 });
    });

    it('falls back to measured dimensions or default minimum size when width/height are undefined', () => {
      const pod: Node = {
        id: 'p1',
        type: 'Pod',
        position: { x: 10, y: 20 },
        measured: { width: 160, height: 90 },
        data: {},
      };
      const bounds = getPodEffectiveBounds(pod);
      expect(bounds.x).toBe(10);
      expect(bounds.y).toBe(20);
      expect(bounds.width).toBe(160);
      expect(bounds.height).toBe(90);
    });

    it('handles undefined pod.data gracefully by falling back to empty object', () => {
      const pod = {
        id: 'p1',
        type: 'Pod',
        position: { x: 30, y: 40 },
        data: undefined as any,
      } as Node;
      const bounds = getPodEffectiveBounds(pod);
      expect(bounds.x).toBe(30);
      expect(bounds.y).toBe(40);
      expect(bounds.width).toBeGreaterThan(0);
      expect(bounds.height).toBeGreaterThan(0);
    });
  });

  describe('isPodOverlappingWithSibling', () => {
    it('returns false when comparing the exact same pod id', () => {
      const podA: Node = { id: 'p1', type: 'Pod', position: { x: 10, y: 10 }, data: {} };
      expect(isPodOverlappingWithSibling(podA, podA)).toBe(false);
    });

    it('returns true when pods have identical or near-identical coordinates', () => {
      const podA: Node = { id: 'p1', type: 'Pod', position: { x: 25, y: 80 }, data: {} };
      const podB: Node = { id: 'p2', type: 'Pod', position: { x: 26, y: 81 }, data: {} };
      expect(isPodOverlappingWithSibling(podA, podB)).toBe(true);
    });

    it('returns true when pod bounding boxes intersect with overlap', () => {
      const podA: Node = {
        id: 'p1',
        type: 'Pod',
        position: { x: 25, y: 50 },
        width: 160,
        height: 80,
        data: {},
      };
      const podB: Node = {
        id: 'p2',
        type: 'Pod',
        position: { x: 100, y: 80 }, // Partially inside podA
        width: 160,
        height: 80,
        data: {},
      };
      expect(isPodOverlappingWithSibling(podA, podB)).toBe(true);
    });

    it('returns false when pods are positioned cleanly without overlap', () => {
      const podA: Node = {
        id: 'p1',
        type: 'Pod',
        position: { x: 24, y: 48 },
        width: 160,
        height: 80,
        data: {},
      };
      const podB: Node = {
        id: 'p2',
        type: 'Pod',
        position: { x: 24, y: 148 }, // 20px gap below podA
        width: 160,
        height: 80,
        data: {},
      };
      expect(isPodOverlappingWithSibling(podA, podB)).toBe(false);
    });
  });

  describe('checkPodOverlapWithSiblings', () => {
    it('returns false when pod does not exist or is not a Pod type', () => {
      const nodes: Node[] = [{ id: 'd1', type: 'Deployment', position: { x: 0, y: 0 }, data: {} }];
      expect(checkPodOverlapWithSiblings('non-existent', nodes)).toEqual({ hasOverlap: false, parentNode: null });
      expect(checkPodOverlapWithSiblings('d1', nodes)).toEqual({ hasOverlap: false, parentNode: null });
    });

    it('returns false when pod has no parent or parent is not a workload controller', () => {
      const standalonePod: Node = { id: 'p1', type: 'Pod', position: { x: 0, y: 0 }, data: {} };
      expect(checkPodOverlapWithSiblings('p1', [standalonePod])).toEqual({ hasOverlap: false, parentNode: null });

      const ns: Node = { id: 'ns1', type: 'Namespace', position: { x: 0, y: 0 }, data: {} };
      const nsPod: Node = { id: 'p2', type: 'Pod', parentId: 'ns1', position: { x: 0, y: 0 }, data: {} };
      expect(checkPodOverlapWithSiblings('p2', [ns, nsPod])).toEqual({ hasOverlap: false, parentNode: null });
    });

    it('returns false when parentId does not exist in allNodes', () => {
      const orphanPod: Node = {
        id: 'p1',
        type: 'Pod',
        parentId: 'non-existent-parent',
        position: { x: 0, y: 0 },
        data: {},
      };
      expect(checkPodOverlapWithSiblings('p1', [orphanPod])).toEqual({ hasOverlap: false, parentNode: null });
    });

    it('detects overlap for a Pod inside Deployment and returns parentNode', () => {
      const deployment: Node = {
        id: 'dep1',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { replicas: 2, label: 'app-dep' },
      };
      const pod1: Node = { id: 'p1', type: 'Pod', parentId: 'dep1', position: { x: 25, y: 80 }, data: {} };
      const pod2: Node = { id: 'p2', type: 'Pod', parentId: 'dep1', position: { x: 25, y: 80 }, data: {} };

      const result = checkPodOverlapWithSiblings('p1', [deployment, pod1, pod2]);
      expect(result.hasOverlap).toBe(true);
      expect(result.parentNode?.id).toBe('dep1');
    });

    it('detects overlap for a Pod inside ReplicaSet', () => {
      const rs: Node = {
        id: 'rs1',
        type: 'ReplicaSet',
        position: { x: 0, y: 0 },
        data: { replicas: 2, label: 'app-rs' },
      };
      const pod1: Node = { id: 'p1', type: 'Pod', parentId: 'rs1', position: { x: 24, y: 30 }, data: {} };
      const pod2: Node = { id: 'p2', type: 'Pod', parentId: 'rs1', position: { x: 24, y: 30 }, data: {} };

      const result = checkPodOverlapWithSiblings('p2', [rs, pod1, pod2]);
      expect(result.hasOverlap).toBe(true);
      expect(result.parentNode?.id).toBe('rs1');
    });

    it('detects overlap for a Pod inside StatefulSet when parentId is stored in data', () => {
      const ss: Node = {
        id: 'ss1',
        type: 'StatefulSet',
        position: { x: 0, y: 0 },
        data: { replicas: 2, label: 'app-ss' },
      };
      const pod1: Node = { id: 'p1', type: 'Pod', data: { parentId: 'ss1' }, position: { x: 25, y: 48 } };
      const pod2: Node = { id: 'p2', type: 'Pod', data: { parentId: 'ss1' }, position: { x: 25, y: 48 } };

      const result = checkPodOverlapWithSiblings('p1', [ss, pod1, pod2]);
      expect(result.hasOverlap).toBe(true);
      expect(result.parentNode?.id).toBe('ss1');
    });

    it('returns false when child pods inside controller are neatly separated', () => {
      const deployment: Node = {
        id: 'dep1',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { replicas: 2, label: 'app-dep' },
      };
      const pod1: Node = {
        id: 'p1',
        type: 'Pod',
        parentId: 'dep1',
        position: { x: 24, y: 48 },
        width: 160,
        height: 80,
        data: {},
      };
      const pod2: Node = {
        id: 'p2',
        type: 'Pod',
        parentId: 'dep1',
        position: { x: 24, y: 150 },
        width: 160,
        height: 80,
        data: {},
      };

      const result = checkPodOverlapWithSiblings('p1', [deployment, pod1, pod2]);
      expect(result.hasOverlap).toBe(false);
      expect(result.parentNode?.id).toBe('dep1');
    });
  });

  describe('autoAdjustWorkloadPodLayout', () => {
    it('returns false when a node is actively being dragged', () => {
      useFlowStore.setState({ draggedNodeId: 'some-node' });
      const parentNode: Node = { id: 'dep1', type: 'Deployment', position: { x: 0, y: 0 }, data: {} };
      const result = autoAdjustWorkloadPodLayout(
        parentNode,
        () => useFlowStore.getState(),
        (patch) => useFlowStore.setState(patch)
      );
      expect(result).toBe(false);
    });

    it('performs Yoga layout auto-adjustment and separates overlapping pods', async () => {
      const deployment: Node = {
        id: 'dep1',
        type: 'Deployment',
        position: { x: 100, y: 100 },
        data: { replicas: 2, label: 'test-app' },
      };
      const pod1: Node = {
        id: 'p1',
        type: 'Pod',
        parentId: 'dep1',
        position: { x: 25, y: 80 },
        data: { label: 'p1' },
      };
      const pod2: Node = {
        id: 'p2',
        type: 'Pod',
        parentId: 'dep1',
        position: { x: 25, y: 80 }, // Stacked at exact same spot
        data: { label: 'p2' },
      };

      useFlowStore.setState({ nodes: [deployment, pod1, pod2] });

      // Fast-forward cooldown timer if any
      await new Promise((r) => setTimeout(r, 60));

      const adjusted = autoAdjustWorkloadPodLayout(
        deployment,
        () => useFlowStore.getState(),
        (patch) => useFlowStore.setState(patch)
      );
      expect(adjusted).toBe(true);

      const updatedNodes = useFlowStore.getState().nodes;
      const updatedP1 = updatedNodes.find((n) => n.id === 'p1');
      const updatedP2 = updatedNodes.find((n) => n.id === 'p2');

      expect(updatedP1).toBeDefined();
      expect(updatedP2).toBeDefined();
      expect(updatedP2!.position.y).toBeGreaterThan(updatedP1!.position.y);
    });

    it('debounces rapid repeated layout adjustments on the same parent node', async () => {
      const deployment: Node = {
        id: 'dep-debounce',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { replicas: 2, label: 'debounce-app' },
      };
      const pod1: Node = { id: 'p1', type: 'Pod', parentId: 'dep-debounce', position: { x: 10, y: 10 }, data: {} };
      const pod2: Node = { id: 'p2', type: 'Pod', parentId: 'dep-debounce', position: { x: 10, y: 10 }, data: {} };
      useFlowStore.setState({ nodes: [deployment, pod1, pod2] });

      await new Promise((r) => setTimeout(r, 60));

      const firstCall = autoAdjustWorkloadPodLayout(
        deployment,
        () => useFlowStore.getState(),
        (patch) => useFlowStore.setState(patch)
      );
      expect(firstCall).toBe(true);

      const secondCall = autoAdjustWorkloadPodLayout(
        deployment,
        () => useFlowStore.getState(),
        (patch) => useFlowStore.setState(patch)
      );
      expect(secondCall).toBe(false);
    });

    it('returns false when pod positions are already optimal and unchanged', async () => {
      const deployment: Node = {
        id: 'dep-steady',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { replicas: 2, label: 'steady-app' },
      };
      const pod1: Node = { id: 'p1', type: 'Pod', parentId: 'dep-steady', position: { x: 10, y: 10 }, data: {} };
      const pod2: Node = { id: 'p2', type: 'Pod', parentId: 'dep-steady', position: { x: 10, y: 10 }, data: {} };
      useFlowStore.setState({ nodes: [deployment, pod1, pod2] });

      await new Promise((r) => setTimeout(r, 60));

      const firstCall = autoAdjustWorkloadPodLayout(
        deployment,
        () => useFlowStore.getState(),
        (patch) => useFlowStore.setState(patch)
      );
      expect(firstCall).toBe(true);

      await new Promise((r) => setTimeout(r, 60));

      const currentDep = useFlowStore.getState().nodes.find((n) => n.id === 'dep-steady')!;
      const secondCall = autoAdjustWorkloadPodLayout(
        currentDep,
        () => useFlowStore.getState(),
        (patch) => useFlowStore.setState(patch)
      );
      expect(secondCall).toBe(false);
    });

    it('treats missing existing pod in currentNodes as position changed', async () => {
      const deployment: Node = {
        id: 'dep-newpod',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { replicas: 1, label: 'newpod-app' },
      };
      useFlowStore.setState({ nodes: [deployment] });

      await new Promise((r) => setTimeout(r, 60));

      const adjusted = autoAdjustWorkloadPodLayout(
        deployment,
        () => useFlowStore.getState(),
        (patch) => useFlowStore.setState(patch)
      );
      expect(adjusted).toBe(true);
    });
  });

  describe('useCanvasPodOverlapAutoCorrection (canvas-level effect)', () => {
    it('finds overlapping controllers and corrects them from one canvas hook', async () => {
      const deployment: Node = {
        id: 'dep-canvas',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { replicas: 2, label: 'canvas-app' },
      };
      const pod1: Node = {
        id: 'canvas-p1',
        type: 'Pod',
        parentId: 'dep-canvas',
        position: { x: 25, y: 80 },
        data: {},
      };
      const pod2: Node = {
        id: 'canvas-p2',
        type: 'Pod',
        parentId: 'dep-canvas',
        position: { x: 25, y: 80 },
        data: {},
      };

      useFlowStore.setState({ nodes: [deployment, pod1, pod2] });
      await new Promise((r) => setTimeout(r, 60));
      expect(findOverlappingWorkloadParentIds(useFlowStore.getState().nodes)).toEqual(['dep-canvas']);

      renderHook(() => useCanvasPodOverlapAutoCorrection());

      const nodesAfter = useFlowStore.getState().nodes;
      const p1After = nodesAfter.find((n) => n.id === 'canvas-p1');
      const p2After = nodesAfter.find((n) => n.id === 'canvas-p2');
      expect(p2After!.position.y).toBeGreaterThan(p1After!.position.y);
      expect(findOverlappingWorkloadParentIds(nodesAfter)).toEqual([]);
    });

    it('returns no conflicts for spaced pods and does nothing while dragging', () => {
      const deployment: Node = {
        id: 'dep-spaced',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { replicas: 2 },
      };
      const pod1: Node = {
        id: 'spaced-p1',
        type: 'Pod',
        parentId: 'dep-spaced',
        position: { x: 0, y: 0 },
        data: {},
      };
      const pod2: Node = {
        id: 'spaced-p2',
        type: 'Pod',
        parentId: 'dep-spaced',
        position: { x: 400, y: 400 },
        data: {},
      };

      useFlowStore.setState({ nodes: [deployment, pod1, pod2], draggedNodeId: null });
      expect(findOverlappingWorkloadParentIds(useFlowStore.getState().nodes)).toEqual([]);

      useFlowStore.setState({ nodes: [deployment, pod1, { ...pod2, position: { x: 25, y: 80 } }], draggedNodeId: 'spaced-p1' });
      const before = useFlowStore.getState().nodes;
      renderHook(() => useCanvasPodOverlapAutoCorrection());
      expect(useFlowStore.getState().nodes).toBe(before);
    });
  });

  describe('usePodOverlapAutoCorrection hook', () => {
    it('automatically checks and corrects overlap when rendered for an overlapping pod', async () => {
      const deployment: Node = {
        id: 'dep1',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        data: { replicas: 2, label: 'auto-app' },
      };
      const pod1: Node = {
        id: 'p1',
        type: 'Pod',
        parentId: 'dep1',
        position: { x: 25, y: 80 },
        data: {},
      };
      const pod2: Node = {
        id: 'p2',
        type: 'Pod',
        parentId: 'dep1',
        position: { x: 25, y: 80 },
        data: {},
      };

      useFlowStore.setState({ nodes: [deployment, pod1, pod2] });
      await new Promise((r) => setTimeout(r, 60));

      renderHook(() => usePodOverlapAutoCorrection('p1'));

      const nodesAfter = useFlowStore.getState().nodes;
      const p1After = nodesAfter.find((n) => n.id === 'p1');
      const p2After = nodesAfter.find((n) => n.id === 'p2');
      expect(p2After!.position.y).toBeGreaterThan(p1After!.position.y);
    });

    it('bails out early when a node is actively being dragged', () => {
      useFlowStore.setState({ draggedNodeId: 'dragging-node-id' });
      const { unmount } = renderHook(() => usePodOverlapAutoCorrection('p1'));
      expect(useFlowStore.getState().draggedNodeId).toBe('dragging-node-id');
      unmount();
    });
  });
});
