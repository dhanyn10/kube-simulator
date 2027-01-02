import { describe, expect, it } from 'vitest';
import { getSelectorIndex } from '@/lib/serviceSelectorIndex';

describe('serviceSelectorIndex', () => {
  const nodes = [
    { id: 'dep-1', type: 'Deployment', data: { label: 'My App' } },
    { id: 'pod-1', type: 'Pod', parentId: 'dep-1', data: { label: 'My App-abc' } },
    { id: 'ns-a', type: 'Namespace', data: { label: 'ns-a' } },
    { id: 'dep-b', type: 'Deployment', parentId: 'ns-a', data: { label: 'API' } },
    { id: 'svc-1', type: 'Service', data: { label: 'My App' } },
  ];

  it('precomputes sanitized labels, controller labels, and namespaces', () => {
    const nodeMap = new Map(nodes.map((node) => [node.id, node]));
    const index = getSelectorIndex(nodes, nodeMap);

    expect(index.getNamespace('dep-1')).toBe('default');
    expect(index.getNamespace('dep-b')).toBe('ns-a');
    expect(index.getWorkloadsByLabel('my-app').map((node) => node.id)).toEqual(['dep-1', 'pod-1']);
    expect(index.getWorkloadsByLabel('api').map((node) => node.id)).toEqual(['dep-b']);
    expect(index.workloadMatchesSelector(nodes[1] as any, 'my-app')).toBe(true);
    expect(index.workloadMatchesSelector(nodes[1] as any, 'missing')).toBe(false);
  });

  it('reuses the index across node maps for the same nodes array', () => {
    const first = getSelectorIndex(nodes, new Map(nodes.map((node) => [node.id, node])));
    const second = getSelectorIndex(nodes, new Map(nodes.map((node) => [node.id, node])));
    expect(second).toBe(first);
  });
});
