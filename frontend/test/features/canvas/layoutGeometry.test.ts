import { describe, it, expect } from 'vitest';
import {
  calculateFitViewport,
  createNodeMap,
  DEFAULT_CANVAS_GRID_SIZE,
  DEFAULT_FIT_MAX_ZOOM,
  DEFAULT_FIT_MIN_ZOOM,
  DEFAULT_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH,
  getAbsoluteNodePosition,
  getAbsoluteNodesBounds,
  getDefaultNodeDimensions,
  getNodeCenterOffset,
  getNodeSize,
  LayoutNodeLike,
  normalizeCanvasGridSize,
} from '@/features/canvas';

describe('layoutGeometry', () => {
  it('returns default dimensions and center offsets for known/unknown node types', () => {
    expect(getDefaultNodeDimensions('Deployment')).toEqual({ width: 320, height: 160 });
    expect(getDefaultNodeDimensions('Service')).toEqual({ width: 180, height: 120 });
    expect(getDefaultNodeDimensions('UnknownType')).toEqual({
      width: DEFAULT_NODE_WIDTH,
      height: DEFAULT_NODE_HEIGHT,
    });
    expect(getDefaultNodeDimensions()).toEqual({
      width: DEFAULT_NODE_WIDTH,
      height: DEFAULT_NODE_HEIGHT,
    });

    expect(getNodeCenterOffset('Service')).toEqual({ x: 90, y: 60 });
    expect(getNodeCenterOffset('UnknownType')).toEqual({ x: 0, y: 0 });
    expect(getNodeCenterOffset()).toEqual({ x: 0, y: 0 });
  });

  it('resolves node size preferring measured, then declared, then type defaults', () => {
    expect(getNodeSize({ type: 'Deployment', measured: { width: 400, height: 300 }, width: 10, height: 10 }))
      .toEqual({ width: 400, height: 300 });
    expect(getNodeSize({ type: 'Deployment', width: 250, height: 180 }))
      .toEqual({ width: 250, height: 180 });
    expect(getNodeSize({ type: 'Service' })).toEqual({ width: 180, height: 120 });
    expect(getNodeSize({ type: 'Service', width: 0, height: -10, measured: { width: NaN, height: 0 } }))
      .toEqual({ width: 180, height: 120 });
  });

  it('creates node map and skips nodes without ids', () => {
    const withId: LayoutNodeLike = { id: 'a', position: { x: 0, y: 0 } };
    const withoutId: LayoutNodeLike = { position: { x: 10, y: 10 } };
    const map = createNodeMap([withId, withoutId]);
    expect(map.size).toBe(1);
    expect(map.get('a')).toBe(withId);
  });

  it('resolves absolute positions recursively, with explicit positions and cycle protection', () => {
    const parent: LayoutNodeLike = { id: 'parent', position: { x: 100, y: 200 } };
    const child: LayoutNodeLike = { id: 'child', parentId: 'parent', position: { x: 50, y: 25 } };
    const map = createNodeMap([parent, child]);

    expect(getAbsoluteNodePosition(parent, map)).toEqual({ x: 100, y: 200 });
    expect(getAbsoluteNodePosition(child, map)).toEqual({ x: 150, y: 225 });

    const missingParent: LayoutNodeLike = { id: 'orphan', parentId: 'missing', position: { x: 10, y: 20 } };
    expect(getAbsoluteNodePosition(missingParent, map)).toEqual({ x: 10, y: 20 });

    const noPosition: LayoutNodeLike = { id: 'no-pos' };
    expect(getAbsoluteNodePosition(noPosition, map)).toEqual({ x: 0, y: 0 });

    const explicitInternal: LayoutNodeLike = {
      id: 'explicit-internal',
      parentId: 'parent',
      position: { x: 50, y: 25 },
      internals: { positionAbsolute: { x: 500, y: 600 } },
    };
    expect(getAbsoluteNodePosition(explicitInternal, createNodeMap([parent, explicitInternal])))
      .toEqual({ x: 500, y: 600 });

    const explicitTop: LayoutNodeLike = {
      id: 'explicit-top',
      parentId: 'parent',
      position: { x: 50, y: 25 },
      positionAbsolute: { x: 700, y: 800 },
    };
    expect(getAbsoluteNodePosition(explicitTop, createNodeMap([parent, explicitTop])))
      .toEqual({ x: 700, y: 800 });

    const cycleA: LayoutNodeLike = { id: 'cycle-a', parentId: 'cycle-b', position: { x: 10, y: 10 } };
    const cycleB: LayoutNodeLike = { id: 'cycle-b', parentId: 'cycle-a', position: { x: 20, y: 20 } };
    expect(getAbsoluteNodePosition(cycleA, createNodeMap([cycleA, cycleB])))
      .toEqual({ x: 30, y: 30 });
  });

  it('computes absolute bounds for nested nodes', () => {
    expect(getAbsoluteNodesBounds([])).toBeNull();

    const parent: LayoutNodeLike = {
      id: 'parent',
      type: 'Namespace',
      position: { x: 1000, y: 1000 },
      width: 100,
      height: 100,
    };
    const child: LayoutNodeLike = {
      id: 'child',
      type: 'Deployment',
      parentId: 'parent',
      position: { x: 0, y: 0 },
      width: 100,
      height: 100,
    };

    const bounds = getAbsoluteNodesBounds([parent, child]);
    expect(bounds).toEqual({
      minX: 1000,
      minY: 1000,
      maxX: 1100,
      maxY: 1100,
      width: 100,
      height: 100,
    });
  });

  it('returns null bounds and viewport when absolute positions overflow to non-finite values', () => {
    const hugeParent: LayoutNodeLike = { id: 'huge-parent', position: { x: 1e308, y: 1e308 } };
    const hugeChild: LayoutNodeLike = {
      id: 'huge-child',
      parentId: 'huge-parent',
      position: { x: 1e308, y: 1e308 },
    };
    const nodes = [hugeParent, hugeChild];

    expect(getAbsoluteNodesBounds(nodes)).toBeNull();
    expect(calculateFitViewport(nodes, 500, 500)).toBeNull();
  });

  it('calculates a clamped centered viewport for child nodes using absolute positions', () => {
    expect(calculateFitViewport([], 500, 500)).toBeNull();
    expect(calculateFitViewport([{ position: { x: 0, y: 0 }, width: 10, height: 10 }], 0, 500)).toBeNull();
    expect(calculateFitViewport([{ position: { x: 0, y: 0 }, width: 10, height: 10 }], 500, 0)).toBeNull();

    const parent: LayoutNodeLike = {
      id: 'parent',
      type: 'Namespace',
      position: { x: 1000, y: 1000 },
      width: 100,
      height: 100,
    };
    const child: LayoutNodeLike = {
      id: 'child',
      type: 'Deployment',
      parentId: 'parent',
      position: { x: 0, y: 0 },
      width: 100,
      height: 100,
    };

    const viewport = calculateFitViewport([parent, child], 500, 500, {
      padding: 0,
      minZoom: 0.5,
      maxZoom: 1,
    });
    expect(viewport).toEqual({
      x: 500 / 2 - 1050,
      y: 500 / 2 - 1050,
      zoom: 1,
    });
  });

  it('clamps scale to minZoom/maxZoom and sanitizes padding', () => {
    const hugeNode: LayoutNodeLike = { position: { x: 0, y: 0 }, width: 10000, height: 10000 };
    expect(calculateFitViewport([hugeNode], 500, 500)?.zoom).toBe(DEFAULT_FIT_MIN_ZOOM);

    const tinyNode: LayoutNodeLike = { position: { x: 0, y: 0 }, width: 10, height: 10 };
    expect(calculateFitViewport([tinyNode], 500, 500)?.zoom).toBe(DEFAULT_FIT_MAX_ZOOM);

    const negativePadding = calculateFitViewport(
      [{ position: { x: 0, y: 0 }, width: 100, height: 100 }],
      500,
      500,
      { padding: -2, minZoom: 0.1, maxZoom: 10 }
    );
    expect(negativePadding?.zoom).toBeCloseTo(5);

    const excessivePadding = calculateFitViewport(
      [{ position: { x: 0, y: 0 }, width: 100, height: 100 }],
      500,
      500,
      { padding: 0.9, minZoom: 0.1, maxZoom: 10 }
    );
    expect(Number.isFinite(excessivePadding?.zoom)).toBe(true);

    const invalidPadding = calculateFitViewport(
      [{ position: { x: 0, y: 0 }, width: 100, height: 100 }],
      500,
      500,
      { padding: NaN, minZoom: 0.1, maxZoom: 10 }
    );
    expect(invalidPadding?.zoom).toBeCloseTo(4.5);
  });

  it('normalizes canvas grid sizes into the allowed range', () => {
    expect(normalizeCanvasGridSize(24)).toBe(24);
    expect(normalizeCanvasGridSize(4)).toBe(8);
    expect(normalizeCanvasGridSize(100)).toBe(64);
    expect(normalizeCanvasGridSize('32')).toBe(32);
    expect(normalizeCanvasGridSize(Number.NaN)).toBe(DEFAULT_CANVAS_GRID_SIZE);
    expect(normalizeCanvasGridSize('invalid')).toBe(DEFAULT_CANVAS_GRID_SIZE);
  });

  it('calculates selection viewport using ancestor context for child nodes', () => {
    const parent: LayoutNodeLike = {
      id: 'parent',
      type: 'Namespace',
      position: { x: 1000, y: 1000 },
      width: 500,
      height: 500,
    };
    const child: LayoutNodeLike = {
      id: 'child',
      type: 'Pod',
      parentId: 'parent',
      position: { x: 50, y: 50 },
      width: 168,
      height: 92,
    };

    const viewport = calculateFitViewport(
      [child],
      500,
      500,
      { padding: 0, minZoom: 0.5, maxZoom: 1 },
      [parent, child]
    );

    expect(viewport).toEqual({
      x: 250 - (1050 + 168 / 2),
      y: 250 - (1050 + 92 / 2),
      zoom: 1,
    });
  });

  it('handles parented nodes without ids and rejects overflowing fit scales', () => {
    const parent: LayoutNodeLike = { id: 'parent', position: { x: 100, y: 200 } };
    const anonymousChild: LayoutNodeLike = {
      parentId: 'parent',
      position: { x: 5, y: 7 },
    };

    expect(getAbsoluteNodePosition(anonymousChild, createNodeMap([parent, anonymousChild])))
      .toEqual({ x: 105, y: 207 });

    const microscopicNode: LayoutNodeLike = {
      position: { x: 0, y: 0 },
      width: Number.MIN_VALUE,
      height: Number.MIN_VALUE,
    };
    expect(calculateFitViewport([microscopicNode], Number.MAX_VALUE, Number.MAX_VALUE)).toBeNull();
  });
});
