import { describe, expect, it } from 'vitest';
import {
  getEdgeGraphIndex,
  getNodeGraphIndex,
} from '@/domain/k8s/nodeGraphIndex';

const makeNodes = () => [
  { id: 'ns1', type: 'Namespace', data: {} },
  { id: 'dep1', type: 'Deployment', parentId: 'ns1', data: { label: 'web' } },
  { id: 'pod1', type: 'Pod', parentId: 'dep1', data: { label: 'web-pod', baseName: 'web' } },
  { id: 'svc1', type: 'Service', data: { label: 'web-svc' } },
  { id: 'role1', type: 'Role', data: { label: 'reader' } },
];

describe('nodeGraphIndex', () => {
  it('builds cached id, type, child, label, and role lookups', () => {
    const nodes = makeNodes();
    const index = getNodeGraphIndex(nodes);

    expect(getNodeGraphIndex(nodes)).toBe(index);
    expect(index.getById('dep1')?.type).toBe('Deployment');
    expect(index.getById('missing')).toBeUndefined();
    expect(index.hasType('Pod')).toBe(true);
    expect(index.hasType('Ingress')).toBe(false);
    expect(index.getByType('Pod').map((n) => n.id)).toEqual(['pod1']);
    expect(index.getByType('Role').map((n) => n.id)).toEqual(['role1']);
    expect(index.getChildren('dep1').map((n) => n.id)).toEqual(['pod1']);
    expect(index.getChildren('ns1').map((n) => n.id)).toEqual(['dep1']);
    expect(index.getNodesByLabel('web').map((n) => n.id)).toEqual(['dep1', 'pod1']);
    expect(index.getNodesByLabel('web-pod').map((n) => n.id)).toEqual(['pod1']);
    expect(index.getByType('Ingress')).toEqual([]);
  });

  it('resolves current node objects after in-place array replacement', () => {
    const nodes = makeNodes();
    const index = getNodeGraphIndex(nodes);
    const original = nodes[2];

    const replacement = { ...original, data: { ...original.data, label: 'web-pod-v2' } };
    nodes[2] = replacement;

    expect(index.getById('pod1')).toBe(replacement);
    expect(index.getByType('Pod')[0]).toBe(replacement);
  });

  it('reuses the index across new arrays with unchanged structure and resolves latest nodes', () => {
    const nodes = makeNodes();
    const index = getNodeGraphIndex(nodes);

    const movedNodes = nodes.map((node, position) => ({
      ...node,
      position: { x: position * 10, y: position * 5 },
    }));
    const movedIndex = getNodeGraphIndex(movedNodes);

    expect(movedIndex).toBe(index);
    expect(index.getById('dep1')).toBe(movedNodes[1]);
  });

  it('rebuilds the index when structural fields change', () => {
    const nodes = makeNodes();
    const index = getNodeGraphIndex(nodes);

    const renamedNodes = nodes.map((node) =>
      node.id === 'dep1' ? { ...node, data: { label: 'web-v2' } } : node
    );
    const renamedIndex = getNodeGraphIndex(renamedNodes);

    expect(renamedIndex).not.toBe(index);
    expect(renamedIndex.getNodesByLabel('web-v2').map((node) => node.id)).toEqual(['dep1']);
  });

  it('indexes edges by source, target, and node with first-match helpers', () => {
    const edges = [
      { id: 'e1', source: 'hpa1', target: 'dep1' },
      { id: 'e2', source: 'svc1', target: 'dep1' },
    ];
    const index = getEdgeGraphIndex(edges);

    expect(getEdgeGraphIndex(edges)).toBe(index);
    expect(index.getBySource('hpa1').map((e) => e.id)).toEqual(['e1']);
    expect(index.getByTarget('dep1').map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(index.getByNode('dep1').map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(index.getFirstBySource('hpa1')?.id).toBe('e1');
    expect(index.getFirstByNode('dep1')?.id).toBe('e1');
    expect(index.getFirstBySource('missing')).toBeUndefined();
  });
});
