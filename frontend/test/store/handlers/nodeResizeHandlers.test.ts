import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resizeHandlers } from '@/store/handlers/nodeResizeHandlers';
import * as helpers from '@/features/canvas/helpers';
import { Node } from '@xyflow/react';

describe('resizeHandlers', () => {
  let storeState: any;

  beforeEach(() => {
    vi.clearAllMocks();
    storeState = {
      nodes: [],
      addLog: vi.fn(),
    };
  });

  const getStore = () => storeState;
  const setStore = (fn: any) => {
    if (typeof fn === 'function') {
      storeState = { ...storeState, ...fn(storeState) };
    } else {
      storeState = { ...storeState, ...fn };
    }
  };

  it('onNodeResize returns early if currentNode is not found in store', () => {
    storeState.nodes = [];
    const handlers = resizeHandlers(setStore, getStore);

    handlers.onNodeResize({}, { id: 'missing' } as Node);
    expect(storeState.nodes).toEqual([]);
  });

  it('onNodeResize resizes standalone node with minimum dimensions', () => {
    const svcNode: Node = { id: 'svc1', type: 'Service', position: { x: 0, y: 0 }, width: 100, height: 50, data: {} };
    storeState.nodes = [svcNode];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'svc1', width: 200, height: 120 } as Node);

    expect(storeState.nodes[0].width).toBe(200);
    expect(storeState.nodes[0].height).toBe(120);
    expect(storeState.nodes[0].data.isManuallyResized).toBe(true);
  });

  it('onNodeResize resizes Pod, syncing sibling pods and updating parent Deployment container bounds', () => {
    const depNode: Node = { id: 'dep1', type: 'Deployment', position: { x: 0, y: 0 }, width: 300, height: 200, data: {} };
    const pod1: Node = { id: 'pod1', type: 'Pod', parentId: 'dep1', position: { x: 10, y: 10 }, width: 100, height: 60, style: { minHeight: 60 }, data: {} };
    const pod2: Node = { id: 'pod2', type: 'Pod', parentId: 'dep1', position: { x: 120, y: 10 }, width: 100, height: 60, data: {} };

    storeState.nodes = [depNode, pod1, pod2];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'pod1', width: 180, height: 80 } as Node);

    const updatedPod1 = storeState.nodes.find((n: Node) => n.id === 'pod1');
    const updatedPod2 = storeState.nodes.find((n: Node) => n.id === 'pod2');

    expect(updatedPod1.width).toBe(180);
    expect(updatedPod2.width).toBe(180);
  });

  it('applyPodResize returns nodes unchanged if parentId or parent Deployment is missing', () => {
    const standalonePod: Node = { id: 'pod1', type: 'Pod', position: { x: 0, y: 0 }, width: 168, height: 60, data: {} };
    storeState.nodes = [standalonePod];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'pod1', width: 200, height: 70 } as Node);

    expect(storeState.nodes[0].width).toBe(200);

    const podWithMissingParent: Node = { id: 'pod2', type: 'Pod', parentId: 'missing-dep', position: { x: 0, y: 0 }, width: 168, height: 60, data: {} };
    storeState.nodes = [podWithMissingParent];
    handlers.onNodeResize({}, { id: 'pod2', width: 220, height: 70 } as Node);

    expect(storeState.nodes[0].width).toBe(220);
  });

  it('onNodeResize resizes Deployment container and relayouts child pods', () => {
    const depNode: Node = { id: 'dep1', type: 'Deployment', position: { x: 0, y: 0 }, width: 300, height: 200, data: {} };
    const childPod: Node = { id: 'pod1', type: 'Pod', parentId: 'dep1', position: { x: 10, y: 10 }, width: 100, height: 60, data: {} };

    storeState.nodes = [depNode, childPod];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep1', width: 500, height: 300 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep1');
    expect(updatedDep.width).toBe(500);
    expect(updatedDep.height).toBe(300);
  });

  it('onNodeResizeStop logs action message and updates lastActionName', () => {
    const node: Node = { id: 'n1', type: 'Deployment', position: { x: 10, y: 20 }, width: 200, height: 150, data: { label: 'My Dep' } };
    storeState.nodes = [node];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResizeStop({}, node);

    expect(storeState.addLog).toHaveBeenCalledWith(
      'info',
      expect.stringContaining("[Canvas Action] Resized card 'My Dep' (Deployment)"),
      'UI'
    );
    expect(storeState.lastActionName).toBe('Resize Element');
  });

  it('onNodeResizeStop handles measured dimensions, missing label fallback, and missing get', () => {
    const node: Node = { id: 'n2', type: 'Service', position: { x: 0, y: 0 }, measured: { width: 180, height: 90 }, data: {} };
    storeState.nodes = [node];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResizeStop({}, node);

    expect(storeState.addLog).toHaveBeenCalledWith(
      'info',
      expect.stringContaining("[Canvas Action] Resized card 'n2' (Service)"),
      'UI'
    );

    const noGetHandlers = resizeHandlers(setStore, undefined as any);
    noGetHandlers.onNodeResizeStop({}, { id: 'n3' } as Node);
    expect(storeState.lastActionName).toBe('Resize Element');
  });

  it('calculateMinContainerBounds and getMinNodeSize handle measured width, style minHeight, and fallback sizes', () => {
    const depNode: Node = { id: 'dep1', type: 'Deployment', position: { x: 0, y: 0 }, width: 100, height: 100, data: {} };
    const pod1: Node = { id: 'p1', type: 'Pod', parentId: 'dep1', position: { x: 10, y: 10 }, measured: { width: 150, height: 80 }, style: { minHeight: '85' }, data: {} };
    const pod2: Node = { id: 'p2', type: 'Pod', parentId: 'dep1', position: { x: 10, y: 100 }, data: {} };

    storeState.nodes = [depNode, pod1, pod2];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep1', width: 0, height: 0 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep1');
    expect(updatedDep.height).toBeGreaterThan(100);

    const fallbackNode: Node = { id: 'f1', type: 'Service', position: { x: 0, y: 0 }, data: {} };
    storeState.nodes = [fallbackNode];
    handlers.onNodeResize({}, { id: 'f1', width: 0, height: 0 } as Node);
  });

  it('covers all fallback branches in calculateMinContainerBounds, syncContainerSizeToBounds, and onNodeResizeStop', () => {
    // 1. Child pod without position.x, position.y, width, height, or measured
    const depNode: Node = { id: 'dep1', type: 'Deployment', position: { x: 10, y: 20 }, width: 200, height: 150, data: { label: 'Dep' } };
    const siblingNode: Node = { id: 'other1', type: 'Service', position: { x: 50, y: 50 }, data: {} };
    const podNoPos: Node = { id: 'pod1', type: 'Pod', parentId: 'dep1', position: {} as any, style: {} as any, data: {} };

    storeState.nodes = [depNode, siblingNode, podNoPos];

    const handlers = resizeHandlers(setStore, getStore);

    // Resize pod without x/y or style.minHeight
    handlers.onNodeResize({}, { id: 'pod1', width: 120, height: 70 } as Node);
    expect(storeState.nodes.find((n: Node) => n.id === 'other1')).toEqual(siblingNode);

    // Resize deployment with missing target node in storeState (testing currentNode fallback in onNodeResizeStop)
    handlers.onNodeResizeStop({}, { id: 'missing-node', type: 'Service', position: { x: 5, y: 5 }, data: {} } as Node);
    expect(storeState.addLog).toHaveBeenCalledWith(
      'info',
      expect.stringContaining("[Canvas Action] Resized card 'missing-node'"),
      'UI'
    );
  });

  it('keeps a right gap equal to the left padding when shrinking a Deployment around a resized Pod', () => {
    const depNode: Node = {
      id: 'dep-padding',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      width: 320,
      height: 240,
      data: {},
    };
    const pod: Node = {
      id: 'pod-padding',
      type: 'Pod',
      parentId: 'dep-padding',
      position: { x: 24, y: 48 },
      width: 226,
      height: 92,
      style: { width: 226, minHeight: 92 },
      measured: { width: 226, height: 92 },
      data: { isManuallyResized: true },
    };
    storeState.nodes = [depNode, pod];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-padding', width: 250, height: 240 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-padding')!;
    const updatedPod = storeState.nodes.find((n: Node) => n.id === 'pod-padding')!;
    const rightGap = (updatedDep.width || 0) - (updatedPod.position.x + (updatedPod.width || 0));

    expect(updatedPod.position.x).toBe(24);
    expect(rightGap).toBe(24);
    expect(updatedPod.width).toBe(226);
    expect(updatedDep.style.width).toBe(updatedDep.width);
    expect(updatedDep.measured).toEqual({ width: updatedDep.width, height: updatedDep.height });
  });

  it('applies the same padding clamp to ReplicaSet cards', () => {
    const replicaSet: Node = {
      id: 'rs1',
      type: 'ReplicaSet',
      position: { x: 0, y: 0 },
      width: 320,
      height: 160,
      data: {},
    };
    const pod: Node = {
      id: 'rs-pod',
      type: 'Pod',
      parentId: 'rs1',
      position: { x: 24, y: 30 },
      width: 226,
      height: 92,
      data: { isManuallyResized: true },
    };
    storeState.nodes = [replicaSet, pod];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'rs1', width: 200, height: 160 } as Node);

    const updatedRs = storeState.nodes.find((n: Node) => n.id === 'rs1')!;
    const updatedPod = storeState.nodes.find((n: Node) => n.id === 'rs-pod')!;

    expect(updatedRs.width).toBe(274);
    expect(updatedPod.width).toBe(226);
    expect((updatedRs.width || 0) - (updatedPod.position.x + (updatedPod.width || 0))).toBe(24);
  });

  it('stops at the child right edge plus padding when the handle is dragged past it', () => {
    const depNode: Node = { id: 'dep-floor', type: 'Deployment', position: { x: 0, y: 0 }, width: 320, height: 240, data: {} };
    const pod: Node = {
      id: 'pod-floor',
      type: 'Pod',
      parentId: 'dep-floor',
      position: { x: 24, y: 48 },
      width: 226,
      height: 92,
      data: { isManuallyResized: true },
    };
    storeState.nodes = [depNode, pod];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-floor', width: 200, height: 240 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-floor')!;
    const updatedPod = storeState.nodes.find((n: Node) => n.id === 'pod-floor')!;

    expect(updatedDep.width).toBe(274);
    expect(updatedPod.width).toBe(226);
    expect((updatedDep.width || 0) - (updatedPod.position.x + (updatedPod.width || 0))).toBe(24);
  });

  it('keeps child pod widths unchanged when the right handle is dragged outward', () => {
    const depNode: Node = { id: 'dep-grow', type: 'Deployment', position: { x: 0, y: 0 }, width: 274, height: 240, data: {} };
    const pod: Node = {
      id: 'pod-grow',
      type: 'Pod',
      parentId: 'dep-grow',
      position: { x: 24, y: 48 },
      width: 226,
      height: 92,
      data: { isManuallyResized: true },
    };
    storeState.nodes = [depNode, pod];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-grow', width: 350, height: 240 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-grow')!;
    const updatedPod = storeState.nodes.find((n: Node) => n.id === 'pod-grow')!;

    expect(updatedDep.width).toBe(350);
    expect(updatedPod.width).toBe(226);
    expect((updatedDep.width || 0) - (updatedPod.position.x + (updatedPod.width || 0))).toBe(100);
  });

  it('lets a grid workload shrink back to one column without widening its Pods', () => {
    const depNode: Node = {
      id: 'dep-grid',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      width: 520,
      height: 180,
      data: { podLayoutMode: 'grid', isManuallyResized: true },
    };
    const pod1: Node = {
      id: 'grid-pod-1',
      type: 'Pod',
      parentId: 'dep-grid',
      position: { x: 24, y: 48 },
      width: 226,
      height: 92,
      data: { isManuallyResized: true },
    };
    const pod2: Node = {
      id: 'grid-pod-2',
      type: 'Pod',
      parentId: 'dep-grid',
      position: { x: 270, y: 48 },
      width: 226,
      height: 92,
      data: { isManuallyResized: true },
    };
    storeState.nodes = [depNode, pod1, pod2];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-grid', width: 200, height: 180 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-grid')!;
    const updatedPods = storeState.nodes.filter((n: Node) => n.type === 'Pod');

    expect(updatedDep.width).toBe(274);
    expect(updatedPods.map(pod => pod.width)).toEqual([226, 226]);
    expect(updatedPods[1].position.y).toBeGreaterThan(updatedPods[0].position.y);
  });

  const createGridWorkload = (id: string, width: number, pods: Node[]) => {
    const depNode: Node = {
      id,
      type: 'Deployment',
      position: { x: 0, y: 0 },
      width,
      height: 180,
      data: { podLayoutMode: 'grid', isManuallyResized: true },
    };
    return [depNode, ...pods];
  };

  const createGridPod = (id: string, parentId: string, x: number, y: number): Node => ({
    id,
    type: 'Pod',
    parentId,
    position: { x, y },
    width: 226,
    height: 92,
    data: { isManuallyResized: true },
  });

  it('stretches during a grid right drag and snaps back on release when no new column appears', () => {
    storeState.nodes = createGridWorkload('dep-grid-snap', 520, [
      createGridPod('snap-pod-1', 'dep-grid-snap', 24, 48),
      createGridPod('snap-pod-2', 'dep-grid-snap', 270, 48),
    ]);

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-grid-snap', width: 600, height: 180 } as Node);

    const stretchedDep = storeState.nodes.find((n: Node) => n.id === 'dep-grid-snap')!;
    expect(stretchedDep.width).toBe(600);

    handlers.onNodeResizeStop({}, { id: 'dep-grid-snap', width: 600, height: 180 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-grid-snap')!;
    const updatedPods = storeState.nodes.filter((n: Node) => n.type === 'Pod');

    expect(updatedDep.width).toBe(520);
    expect(updatedPods.map(pod => pod.position.x)).toEqual([24, 270]);
    expect(updatedPods.map(pod => pod.width)).toEqual([226, 226]);
  });

  it('snaps a brand new grid card from one column to two columns on release', () => {
    storeState.nodes = createGridWorkload('dep-grid-new', 274, [
      createGridPod('new-pod-1', 'dep-grid-new', 24, 48),
      createGridPod('new-pod-2', 'dep-grid-new', 24, 160),
    ]);

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-grid-new', width: 600, height: 180 } as Node);

    const stretchedDep = storeState.nodes.find((n: Node) => n.id === 'dep-grid-new')!;
    expect(stretchedDep.width).toBe(600);

    handlers.onNodeResizeStop({}, { id: 'dep-grid-new', width: 600, height: 180 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-grid-new')!;
    const updatedPods = storeState.nodes.filter((n: Node) => n.type === 'Pod');

    // 24px padding + 2 Pod columns + one 20px gap = 520px, not the stretched 600px.
    expect(updatedDep.width).toBe(520);
    expect(updatedPods.map(pod => pod.position.x)).toEqual([24, 270]);
  });

  it('snaps a grid card to the exact padding plus Pod column width on release', () => {
    storeState.nodes = createGridWorkload('dep-grid-grow', 520, [
      createGridPod('grow-pod-1', 'dep-grid-grow', 24, 48),
      createGridPod('grow-pod-2', 'dep-grid-grow', 270, 48),
      createGridPod('grow-pod-3', 'dep-grid-grow', 24, 160),
    ]);

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-grid-grow', width: 770, height: 180 } as Node);
    handlers.onNodeResizeStop({}, { id: 'dep-grid-grow', width: 770, height: 180 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-grid-grow')!;
    const thirdPod = storeState.nodes.find((n: Node) => n.id === 'grow-pod-3')!;

    // 24 + 226 + 20 + 226 + 20 + 226 + 24 = 766px for three columns.
    expect(updatedDep.width).toBe(766);
    expect(thirdPod.position.x).toBe(516);
  });

  it('leaves grid workloads untouched when only the height changes', () => {
    storeState.nodes = createGridWorkload('dep-grid-tall', 520, [
      createGridPod('tall-pod-1', 'dep-grid-tall', 24, 48),
      createGridPod('tall-pod-2', 'dep-grid-tall', 270, 48),
    ]);

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-grid-tall', width: 520, height: 320 } as Node);
    handlers.onNodeResizeStop({}, { id: 'dep-grid-tall', width: 520, height: 320 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-grid-tall')!;

    expect(updatedDep.width).toBe(520);
    expect(updatedDep.height).toBe(320);
  });

  it('snaps a vertical workload card back to its Pod width on release', () => {
    storeState.nodes = [
      {
        id: 'dep-vertical-snap',
        type: 'Deployment',
        position: { x: 0, y: 0 },
        width: 274,
        height: 180,
        measured: { width: 274, height: 180 },
        style: { width: 274, height: 180 },
        data: { label: 'web', podLayoutMode: 'vertical' },
      },
      {
        id: 'vert-pod-1',
        type: 'Pod',
        parentId: 'dep-vertical-snap',
        position: { x: 24, y: 48 },
        width: 226,
        height: 92,
        measured: { width: 226, height: 92 },
        data: { label: 'web-1', parentId: 'dep-vertical-snap' },
      },
    ];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-vertical-snap', width: 600, height: 180 } as Node);

    const stretchedDep = storeState.nodes.find((n: Node) => n.id === 'dep-vertical-snap')!;
    expect(stretchedDep.width).toBe(600);

    handlers.onNodeResizeStop({}, { id: 'dep-vertical-snap', width: 600, height: 180 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-vertical-snap')!;
    expect(updatedDep.width).toBe(216);
  });

  it('snaps ReplicaSet and StatefulSet workload cards back to their Pod width on release', () => {
    for (const workloadType of ['ReplicaSet', 'StatefulSet'] as const) {
      const id = `${workloadType.toLowerCase()}-snap`;
      storeState.nodes = [
        {
          id,
          type: workloadType,
          position: { x: 0, y: 0 },
          width: 216,
          height: 180,
          measured: { width: 216, height: 180 },
          style: { width: 216, height: 180 },
          data: { label: id, podLayoutMode: 'vertical' },
        },
        {
          id: `${id}-pod-1`,
          type: 'Pod',
          parentId: id,
          position: { x: 24, y: 48 },
          width: 168,
          height: 92,
          measured: { width: 168, height: 92 },
          data: { label: 'pod-1', parentId: id },
        },
      ];

      const handlers = resizeHandlers(setStore, getStore);
      handlers.onNodeResize({}, { id, width: 500, height: 180 } as Node);
      expect(storeState.nodes.find((n: Node) => n.id === id)!.width).toBe(500);

      handlers.onNodeResizeStop({}, { id, width: 500, height: 180 } as Node);
      expect(storeState.nodes.find((n: Node) => n.id === id)!.width).toBe(216);
    }
  });

  it('covers calculateMinContainerBounds and syncContainerSizeToBounds fallbacks via layoutPodsInDeployment spy', () => {
    const layoutSpy = vi.spyOn(helpers, 'layoutPodsInDeployment').mockReturnValue([
      {
        id: 'p1',
        type: 'Pod',
        position: { x: 0, y: 0 },
        width: undefined as any,
        measured: { width: 150, height: 70 },
        height: undefined as any,
        data: {},
      } as Node,
      {
        id: 'p2',
        type: 'Pod',
        position: { x: 0, y: 0 },
        width: undefined as any,
        measured: undefined,
        height: undefined as any,
        style: { minHeight: '90' },
        data: {},
      } as Node,
      {
        id: 'p3',
        type: 'Pod',
        position: { x: 0, y: 0 },
        width: undefined as any,
        measured: undefined,
        height: undefined as any,
        style: undefined,
        data: {},
      } as Node,
    ]);

    const depWithoutSize: Node = {
      id: 'dep-no-size',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      width: undefined as any,
      height: undefined as any,
      data: {},
    };
    const childPod: Node = {
      id: 'p1',
      type: 'Pod',
      parentId: 'dep-no-size',
      position: { x: 0, y: 0 },
      width: 100,
      height: 60,
      data: {},
    };

    storeState.nodes = [depWithoutSize, childPod];

    const handlers = resizeHandlers(setStore, getStore);
    // Resize the child pod so depWithoutSize retains width: undefined and height: undefined during applyPodResize
    handlers.onNodeResize({}, { id: 'p1', width: 120, height: 70 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-no-size');
    expect(updatedDep.width).toBeGreaterThanOrEqual(160);
    expect(updatedDep.height).toBeGreaterThanOrEqual(90);

    layoutSpy.mockRestore();
  });

  it('falls back to default pod data for container nodes without data and preserves unrelated nodes', () => {
    const depNode: Node = {
      id: 'dep-no-data',
      type: 'Deployment',
      position: { x: 0, y: 0 },
      width: 300,
      height: 200,
      data: undefined as any,
    };
    const pod: Node = {
      id: 'no-data-pod',
      type: 'Pod',
      parentId: 'dep-no-data',
      position: { x: 24, y: 48 },
      width: 168,
      height: 92,
      data: {},
    };
    const unrelatedNode: Node = {
      id: 'svc-unrelated',
      type: 'Service',
      position: { x: 40, y: 40 },
      width: 150,
      height: 88,
      data: { label: 'unrelated' },
    };
    storeState.nodes = [depNode, pod, unrelatedNode];

    const handlers = resizeHandlers(setStore, getStore);
    handlers.onNodeResize({}, { id: 'dep-no-data', width: 500, height: 300 } as Node);

    const updatedDep = storeState.nodes.find((n: Node) => n.id === 'dep-no-data')!;

    expect(updatedDep.width).toBe(500);
    // Nodes absent from the relayout result keep their existing object.
    expect(storeState.nodes.find((n: Node) => n.id === 'svc-unrelated')).toEqual(unrelatedNode);
  });
});
