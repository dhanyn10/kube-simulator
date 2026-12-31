import { describe, it, expect, vi } from 'vitest';
import dagre from 'dagre';
import { Node, Edge } from '@xyflow/react';
import { computeAutoLayout } from '@/features/canvas';

const node = (id: string, overrides: Partial<Node> = {}): Node => ({
  id,
  position: { x: 0, y: 0 },
  data: {},
  ...overrides,
});

describe('computeAutoLayout', () => {
  it('lays out top-level nodes in LR and TB directions and keeps child nodes untouched', () => {
    const parent = node('parent', {
      type: 'Deployment',
      position: { x: 0, y: 0 },
      width: 320,
      height: 160,
    });
    const child = node('child', {
      type: 'Pod',
      parentId: 'parent',
      position: { x: 12, y: 34 },
      width: 168,
      height: 92,
    });
    const service = node('service', {
      type: 'Service',
      position: { x: 0, y: 0 },
      width: 180,
      height: 120,
    });
    const edges: Edge[] = [{ id: 'e1', source: 'parent', target: 'service' }];

    const lrNodes = computeAutoLayout([parent, child, service], edges, 'LR');
    const lrParent = lrNodes.find((n) => n.id === 'parent')!;
    const lrService = lrNodes.find((n) => n.id === 'service')!;
    const lrChild = lrNodes.find((n) => n.id === 'child')!;

    expect(Number.isFinite(lrParent.position.x)).toBe(true);
    expect(Number.isFinite(lrService.position.x)).toBe(true);
    expect(lrService.position.x).toBeGreaterThan(lrParent.position.x);
    expect(lrChild.position).toEqual({ x: 12, y: 34 });

    const tbNodes = computeAutoLayout([parent, child, service], edges, 'TB');
    const tbParent = tbNodes.find((n) => n.id === 'parent')!;
    const tbService = tbNodes.find((n) => n.id === 'service')!;
    expect(tbService.position.y).toBeGreaterThan(tbParent.position.y);
  });

  it('normalizes edges through child nodes, deduplicates, and skips self-loops/missing endpoints', () => {
    const deployment = node('deployment', {
      type: 'Deployment',
      position: { x: 0, y: 0 },
      width: 320,
      height: 160,
    });
    const pod = node('pod', {
      type: 'Pod',
      parentId: 'deployment',
      position: { x: 10, y: 10 },
      width: 168,
      height: 92,
    });
    const service = node('service', {
      type: 'Service',
      position: { x: 0, y: 0 },
      width: 180,
      height: 120,
    });
    const edges: Edge[] = [
      { id: 'e1', source: 'service', target: 'pod' },
      { id: 'e2', source: 'service', target: 'deployment' },
      { id: 'e3', source: 'pod', target: 'deployment' },
      { id: 'e4', source: 'missing-node', target: 'service' },
    ];

    const result = computeAutoLayout([deployment, pod, service], edges, 'LR');
    const laidOutDeployment = result.find((n) => n.id === 'deployment')!;
    const laidOutService = result.find((n) => n.id === 'service')!;
    const laidOutPod = result.find((n) => n.id === 'pod')!;

    expect(laidOutDeployment.position.x).toBeGreaterThan(laidOutService.position.x);
    expect(laidOutPod.position).toEqual({ x: 10, y: 10 });
  });

  it('keeps grouped nodes together with preserved relative offsets', () => {
    const groupedA = node('group-a', {
      type: 'Pod',
      position: { x: 100, y: 100 },
      width: 100,
      height: 80,
      data: { groupId: 'group-1' },
    });
    const groupedB = node('group-b', {
      type: 'Service',
      position: { x: 160, y: 130 },
      width: 80,
      height: 60,
      data: { groupId: 'group-1' },
    });
    const standalone = node('standalone', {
      type: 'Service',
      position: { x: 0, y: 0 },
      width: 180,
      height: 120,
    });
    const edges: Edge[] = [{ id: 'e1', source: 'standalone', target: 'group-a' }];

    const result = computeAutoLayout([groupedA, groupedB, standalone], edges, 'LR');
    const layoutA = result.find((n) => n.id === 'group-a')!;
    const layoutB = result.find((n) => n.id === 'group-b')!;
    const layoutStandalone = result.find((n) => n.id === 'standalone')!;

    expect(layoutB.position.x - layoutA.position.x).toBe(60);
    expect(layoutB.position.y - layoutA.position.y).toBe(30);
    expect(layoutA.position.x).toBeGreaterThan(layoutStandalone.position.x);
  });

  it('places disconnected top-level nodes without overlapping positions', () => {
    const nodes = [
      node('d1', { type: 'Deployment', width: 320, height: 160 }),
      node('d2', { type: 'Service', width: 180, height: 120 }),
      node('d3', { type: 'Pod', width: 168, height: 92 }),
    ];

    const result = computeAutoLayout(nodes, [], 'LR');
    const uniquePositions = new Set(result.map((n) => `${n.position.x},${n.position.y}`));
    expect(uniquePositions.size).toBe(3);
  });

  it('returns nodes unchanged when there are no top-level nodes', () => {
    const nodes = [node('child', { parentId: 'missing-parent', position: { x: 5, y: 6 } })];
    const result = computeAutoLayout(nodes, [], 'LR');
    expect(result).toBe(nodes);
  });

  it('ignores nodes without ids and orphaned children while building edge anchors', () => {
    const deployment = node('deployment', {
      type: 'Deployment',
      width: 320,
      height: 160,
    });
    const noId = node('', { type: 'Pod' });
    const orphan = node('orphan', { parentId: 'missing-parent', type: 'Pod' });
    const edges: Edge[] = [{ id: 'e1', source: 'deployment', target: 'deployment' }];

    const result = computeAutoLayout([deployment, noId, orphan], edges, 'LR');

    expect(result).toHaveLength(3);
    expect(result.find((item) => item.id === 'deployment')).toBeDefined();
  });

  it('leaves nodes untouched when dagre produces no finite position', () => {
    const layoutSpy = vi.spyOn(dagre, 'layout').mockImplementation((graph: any) => {
      graph.removeNode('solo');
    });
    const solo = node('solo', { type: 'Deployment', width: 320, height: 160 });

    try {
      const result = computeAutoLayout([solo], [], 'LR');
      expect(result[0]).toBe(solo);
    } finally {
      layoutSpy.mockRestore();
    }
  });

  it('uses type-based default dimensions when measured/declared sizes are missing', () => {
    const deployment = node('dep', { type: 'Deployment' });
    const service = node('svc', { type: 'Service' });
    const edges: Edge[] = [{ id: 'e1', source: 'dep', target: 'svc' }];

    const result = computeAutoLayout([deployment, service], edges, 'LR');
    const layoutDep = result.find((n) => n.id === 'dep')!;
    const layoutSvc = result.find((n) => n.id === 'svc')!;

    expect(Number.isFinite(layoutDep.position.x)).toBe(true);
    expect(Number.isFinite(layoutSvc.position.x)).toBe(true);
    expect(layoutSvc.position.x - layoutDep.position.x).toBeGreaterThan(320 / 2 + 180 / 2);
  });

  it('falls back to zero positions and keeps bounds when grouped nodes are contained', () => {
    const noPosition = node('no-position', {
      position: undefined as any,
      width: 100,
      height: 80,
    });
    const groupedOuter = node('group-outer', {
      position: { x: 100, y: 100 },
      width: 200,
      height: 200,
      data: { groupId: 'contained-group' },
    });
    const groupedInner = node('group-inner', {
      position: { x: 150, y: 150 },
      width: 10,
      height: 10,
      data: { groupId: 'contained-group' },
    });

    const result = computeAutoLayout([noPosition, groupedOuter, groupedInner], [], 'LR');
    const layoutOuter = result.find((item) => item.id === 'group-outer')!;
    const layoutInner = result.find((item) => item.id === 'group-inner')!;

    expect(result.find((item) => item.id === 'no-position')?.position).toEqual(
      expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) })
    );
    expect(layoutInner.position.x - layoutOuter.position.x).toBe(50);
    expect(layoutInner.position.y - layoutOuter.position.y).toBe(50);
  });

  it('ignores cyclic parent nodes that do not map to a top-level layout entity', () => {
    const topLevel = node('top-level', { type: 'Deployment', width: 320, height: 160 });
    const cyclic = node('cyclic', {
      parentId: 'cyclic',
      position: { x: 5, y: 6 },
      width: 120,
      height: 80,
    });
    const edges: Edge[] = [{ id: 'e1', source: 'top-level', target: 'cyclic' }];

    const result = computeAutoLayout([topLevel, cyclic], edges, 'LR');

    expect(result.find((item) => item.id === 'cyclic')?.position).toEqual({ x: 5, y: 6 });
    expect(Number.isFinite(result.find((item) => item.id === 'top-level')!.position.x)).toBe(true);
  });
});
