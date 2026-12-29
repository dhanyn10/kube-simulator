import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  resolveMiniMapNodeSize,
  resolveAbsoluteNodePosition,
  buildMiniMapEdgeLines,
} from '@/features/layout/minimapEdges';
import * as helpers from '@/features/canvas/helpers';
import { getBezierPath, Position } from '@xyflow/react';

describe('minimapEdges helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps container and child nodes on their exact layout dimensions', () => {
    expect(resolveMiniMapNodeSize({ type: 'Deployment', width: 270, height: 400 } as any, 'dep', 0, 0)).toEqual({
      finalWidth: 270,
      finalHeight: 400,
    });
    expect(
      resolveMiniMapNodeSize({ id: 'pod', parentId: 'dep' } as any, 'pod', 0, 0)
    ).toEqual({ finalWidth: 0, finalHeight: 0 });
  });

  it('prefers DOM-measured dimensions for leaf nodes', () => {
    vi.spyOn(helpers, 'getDomMeasuredNodeSize').mockReturnValue({ width: 175, height: 250 });
    expect(resolveMiniMapNodeSize({ type: 'Pod' } as any, 'pod', 0, 0)).toEqual({
      finalWidth: 175,
      finalHeight: 250,
    });
  });

  it('returns the node position when its parent is missing', () => {
    const node = { id: 'child', parentId: 'missing', position: { x: 5, y: 6 } };
    expect(resolveAbsoluteNodePosition(node, new Map())).toEqual({ x: 5, y: 6 });
  });

  it('defaults missing positions to the origin', () => {
    expect(resolveAbsoluteNodePosition({ id: 'floating' }, new Map())).toEqual({ x: 0, y: 0 });
  });

  it('uses explicit top and bottom handle sides', () => {
    const sourceRect = { x: 0, y: 0, width: 100, height: 40 };
    const nodes = [
      { id: 'src', position: { x: 0, y: 0 }, width: 100, height: 40 },
      { id: 'dst', position: { x: 0, y: 200 }, width: 100, height: 40 },
    ];
    const lines = buildMiniMapEdgeLines('src', sourceRect, nodes, [
      { id: 'e-top-bottom', source: 'src', target: 'dst', sourceHandle: 'top-1', targetHandle: 'bottom-1' },
    ]);

    expect(lines).toHaveLength(1);
  });

  it('infers left/right sides when the target is to the left', () => {
    const sourceRect = { x: 200, y: 0, width: 100, height: 40 };
    const nodes = [
      { id: 'src', position: { x: 200, y: 0 }, width: 100, height: 40 },
      { id: 'dst', position: { x: 0, y: 0 }, width: 100, height: 40 },
    ];
    const lines = buildMiniMapEdgeLines('src', sourceRect, nodes, [
      { id: 'e-left', source: 'src', target: 'dst', sourceHandle: 'weird', targetHandle: 'weird' },
    ]);

    expect(lines).toHaveLength(1);
  });

  it('infers top/bottom sides when the target is above', () => {
    const sourceRect = { x: 0, y: 200, width: 100, height: 40 };
    const nodes = [
      { id: 'src', position: { x: 0, y: 200 }, width: 100, height: 40 },
      { id: 'dst', position: { x: 0, y: 0 }, width: 100, height: 40 },
    ];
    const lines = buildMiniMapEdgeLines('src', sourceRect, nodes, [
      { id: 'e-above', source: 'src', target: 'dst', sourceHandle: 'weird', targetHandle: 'weird' },
    ]);

    expect(lines).toHaveLength(1);
  });

  it('falls back to zero size for targets without measured dimensions and supports id fallbacks', () => {
    const sourceRect = { x: 0, y: 0, width: 100, height: 40 };
    const nodes = [
      { id: 'src', position: { x: 0, y: 0 }, width: 100, height: 40 },
      { id: 'dst' },
    ];
    const lines = buildMiniMapEdgeLines('src', sourceRect, nodes, [
      { source: 'src', target: 'dst', sourceHandle: 'right', targetHandle: 'left' },
    ]);

    expect(lines).toHaveLength(1);
    expect(lines[0].id).toBe('src-dst');
  });

  it('skips self-loop edges', () => {
    const sourceRect = { x: 0, y: 0, width: 100, height: 40 };
    const nodes = [{ id: 'src', position: { x: 0, y: 0 }, width: 100, height: 40 }];
    const lines = buildMiniMapEdgeLines('src', sourceRect, nodes, [
      { id: 'self', source: 'src', target: 'src' },
    ]);

    expect(lines).toEqual([]);
  });

  it('infers vertical handle sides for edges without handle ids', () => {
    const sourceRect = { x: 0, y: 0, width: 100, height: 40 };
    const targetRect = { x: 0, y: 200, width: 100, height: 40 };
    const nodes = [
      { id: 'src', position: { x: 0, y: 0 }, width: 100, height: 40 },
      { id: 'dst', position: { x: 0, y: 200 }, width: 100, height: 40 },
    ];
    const lines = buildMiniMapEdgeLines('src', sourceRect, nodes, [
      { id: 'e1', source: 'src', target: 'dst' },
    ]);

    expect(lines).toHaveLength(1);
    const [expectedPath] = getBezierPath({
      sourceX: 50,
      sourceY: 40,
      sourcePosition: Position.Bottom,
      targetX: 50,
      targetY: 200,
      targetPosition: Position.Top,
    });
    expect(lines[0].path).toBe(expectedPath);
    expect(lines[0].color).toBe('#6366f1');
  });

  it('falls back to inferred horizontal sides for unknown handle ids', () => {
    const sourceRect = { x: 0, y: 0, width: 100, height: 40 };
    const targetRect = { x: 200, y: 0, width: 100, height: 40 };
    const nodes = [
      { id: 'src', position: { x: 0, y: 0 }, width: 100, height: 40 },
      { id: 'dst', position: { x: 200, y: 0 }, width: 100, height: 40 },
    ];
    const lines = buildMiniMapEdgeLines('src', sourceRect, nodes, [
      { id: 'e1', source: 'src', target: 'dst', sourceHandle: 'weird', targetHandle: 'weird' },
    ]);

    expect(lines).toHaveLength(1);
    const [expectedPath] = getBezierPath({
      sourceX: 100,
      sourceY: 20,
      sourcePosition: Position.Right,
      targetX: 200,
      targetY: 20,
      targetPosition: Position.Left,
    });
    expect(lines[0].path).toBe(expectedPath);
  });
});
