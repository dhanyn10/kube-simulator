import { describe, it, expect } from 'vitest';
import type { Node } from '@xyflow/react';
import { findNodeById } from '@/features/nodes/nodeLookup';

const makeNode = (id: string, extra: Partial<Node> = {}): Node => ({
  id,
  type: 'Pod',
  position: { x: 0, y: 0 },
  data: {},
  ...extra,
});

describe('findNodeById', () => {
  it('finds a node by id and returns undefined when missing', () => {
    const nodes = [makeNode('a'), makeNode('b'), makeNode('c')];

    expect(findNodeById(nodes, 'b')?.id).toBe('b');
    expect(findNodeById(nodes, 'missing')).toBeUndefined();
  });

  it('returns the fresh node after an in-place entry replacement at the same index', () => {
    const original = makeNode('a', { data: { label: 'old' } });
    const nodes = [original, makeNode('b')];

    expect(findNodeById(nodes, 'a')).toBe(original);

    const replaced = makeNode('a', { data: { label: 'new' } });
    nodes[0] = replaced;

    expect(findNodeById(nodes, 'a')).toBe(replaced);
  });

  it('falls back to a scan when the array was reordered in place', () => {
    const nodes = [makeNode('a'), makeNode('b'), makeNode('c')];

    expect(findNodeById(nodes, 'a')?.id).toBe('a');

    nodes.reverse();

    expect(findNodeById(nodes, 'a')?.id).toBe('a');
    expect(findNodeById(nodes, 'c')?.id).toBe('c');
  });

  it('finds a node appended in place via fallback scan', () => {
    const nodes = [makeNode('a')];

    expect(findNodeById(nodes, 'a')?.id).toBe('a');

    const appended = makeNode('b');
    nodes.push(appended);

    expect(findNodeById(nodes, 'b')).toBe(appended);
  });
});
