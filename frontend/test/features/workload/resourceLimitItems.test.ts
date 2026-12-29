import { describe, it, expect, vi } from 'vitest';
import { Node } from '@xyflow/react';
import {
  clearResourceLimitPatch,
  countResourceLimitUsage,
  getConnectedResourceLimitItem,
  getNodeResourceLimitItem,
  getResourceLimitPatch,
  mergeEmbeddedResourceLimitItems,
  migrateNodeResourceLimitData,
  normalizeResourceLimitItem,
  normalizeResourceLimitItems,
  parseCpuQuantity,
  parseMemoryQuantity,
  resolveResourceLimitItem,
} from '@/domain/k8s/resourceLimitItems';
import { K8sResourceLimitItem } from '@/types';

const item: K8sResourceLimitItem = {
  id: 'rl-1',
  name: 'standard',
  cpuRequest: '250m',
  cpuLimit: '500m',
  memoryRequest: '256Mi',
  memoryLimit: '512Mi',
};

describe('resourceLimitItems', () => {
  it('normalizes legacy field names', () => {
    expect(normalizeResourceLimitItem({
      id: 'legacy',
      name: 'legacy',
      requestCpu: '100m',
      limitCpu: '200m',
      requestMemory: '64Mi',
      limitMemory: '128Mi',
    })).toMatchObject({
      cpuRequest: '100m',
      cpuLimit: '200m',
      memoryRequest: '64Mi',
      memoryLimit: '128Mi',
    });
  });

  it('applies only non-empty overrides', () => {
    expect(resolveResourceLimitItem(item, { cpuLimit: '1000m', memoryLimit: '' })).toMatchObject({
      cpuRequest: '250m',
      cpuLimit: '1000m',
      memoryLimit: '512Mi',
    });
  });

  it('resolves a referenced item before attached or flat values', () => {
    const data = {
      label: 'dep',
      resourceLimitItemId: 'rl-1',
      resourceLimitOverrides: { cpuLimit: '800m' },
      resourceLimits: [{ id: 'old', name: 'old', cpuLimit: '100m' }],
      cpuLimit: '50m',
    };
    expect(getNodeResourceLimitItem(data, [item])).toMatchObject({ id: 'rl-1', cpuLimit: '800m' });
  });

  it('supports legacy flat fields and attached items when no library reference exists', () => {
    expect(getNodeResourceLimitItem({
      label: 'legacy-dep',
      requestCpu: '100m',
      limitCpu: '200m',
      requestMemory: '64Mi',
      limitMemory: '128Mi',
    }, [])).toMatchObject({ cpuRequest: '100m', cpuLimit: '200m' });

    expect(getNodeResourceLimitItem({ resourceLimits: [item] }, [])).toMatchObject({ id: 'rl-1' });
    expect(getNodeResourceLimitItem({ label: 'empty' }, [])).toBeNull();
  });

  it('builds an attach patch with cached values and a single active source', () => {
    const patch = getResourceLimitPatch({ cpuLimit: '50m' }, item, {});
    expect(patch).toMatchObject({
      resourceLimitItemId: 'rl-1',
      resourceLimits: [expect.objectContaining({ id: 'rl-1' })],
      cpuLimit: '500m',
    });
  });

  it('clears references and cached values on detach', () => {
    const patch = clearResourceLimitPatch({
      resourceLimitItemId: 'rl-1',
      resourceLimitOverrides: { cpuLimit: '800m' },
      resourceLimits: [item],
      cpuLimit: '800m',
      memoryLimit: '512Mi',
    }, 'rl-1');
    expect(patch).toMatchObject({ resourceLimitItemId: undefined, resourceLimits: [] });
    expect(patch.cpuLimit).toBeUndefined();
  });

  it('counts direct and legacy usage', () => {
    const nodes = [
      { id: 'a', data: { resourceLimitItemId: 'rl-1' } },
      { id: 'b', data: { resourceLimits: [item] } },
      { id: 'c', data: {} },
    ] as Node[];
    expect(countResourceLimitUsage(nodes, 'rl-1')).toBe(2);
  });

  it('migrates attached values into a library reference', () => {
    expect(migrateNodeResourceLimitData({ label: 'dep', resourceLimits: [item] })).toMatchObject({
      resourceLimitItemId: 'rl-1',
    });
    expect(migrateNodeResourceLimitData({ resourceLimitItemId: 'rl-1' })).toBeNull();
  });

  it('reads values from a connected ResourceLimit node', () => {
    const connected = { id: 'rl-node', type: 'ResourceLimit', data: { label: 'node-limit', ...item } } as Node;
    const workload = { id: 'dep', type: 'Deployment', data: {} } as Node;
    const nodeMap = new Map([[connected.id, connected], [workload.id, workload]]);
    const targetEdgeMap = new Map([[workload.id, [{ source: connected.id, target: workload.id }]]]);

    expect(getConnectedResourceLimitItem(
      [workload.id],
      targetEdgeMap,
      new Map(),
      nodeMap
    )).toMatchObject({ cpuLimit: '500m', memoryLimit: '512Mi' });
  });

  it('rejects invalid, zero, and negative quantities', () => {
    expect(parseCpuQuantity('500m').value).toBe(500);
    expect(parseCpuQuantity('1.5').value).toBe(1500);
    expect(parseCpuQuantity('invalid').error).toBeTruthy();
    expect(parseCpuQuantity('0m').error).toBeTruthy();
    expect(parseCpuQuantity('-1').error).toBeTruthy();

    expect(parseMemoryQuantity('1Gi').value).toBe(1024);
    expect(parseMemoryQuantity('invalid').error).toBeTruthy();
    expect(parseMemoryQuantity('0Mi').error).toBeTruthy();
    expect(parseMemoryQuantity('-1Mi').error).toBeTruthy();
  });

  it('handles missing inputs and unnamed resource limit nodes', () => {
    expect(resolveResourceLimitItem(null)).toBeNull();
    expect(getNodeResourceLimitItem(undefined, [])).toBeNull();
    expect(getResourceLimitPatch(undefined, null as any)).toEqual({});

    const connected = { id: 'rl-node', type: 'ResourceLimit', data: {} } as Node;
    const workload = { id: 'dep', type: 'Deployment', data: {} } as Node;
    const nodeMap = new Map([[connected.id, connected], [workload.id, workload]]);
    const targetEdgeMap = new Map([[workload.id, [{ source: connected.id, target: workload.id }]]]);

    expect(getConnectedResourceLimitItem(
      [workload.id],
      targetEdgeMap,
      new Map(),
      nodeMap
    )).toMatchObject({ id: 'rl-node', name: 'Resource Limit' });
  });

  it('parses unitless memory quantities as bytes', () => {
    expect(parseMemoryQuantity('1048576').value).toBe(1);
  });

  it('skips embedded items that are missing an id or a name when merging', () => {
    const nodes = [
      {
        id: 'node-with-incomplete-limits',
        data: {
          resourceLimits: [
            { name: 'missing-id', cpuLimit: '100m' },
            { id: 'missing-name', cpuLimit: '200m' },
          ],
        },
      },
    ] as unknown as Node[];

    const result = mergeEmbeddedResourceLimitItems(nodes, []);

    expect(result.added).toEqual([]);
    expect(result.items).toEqual([]);
  });

  it('covers missing attached arrays, quantity validation edges, and legacy normalization lists', () => {
    expect(migrateNodeResourceLimitData({ label: 'plain' })).toBeNull();
    expect(migrateNodeResourceLimitData({ resourceLimits: [] })).toBeNull();
    expect(migrateNodeResourceLimitData({ resourceLimits: 'invalid' } as any)).toBeNull();

    const merged = mergeEmbeddedResourceLimitItems(
      [{ id: 'node-without-limits', data: {} }] as Node[],
      []
    );
    expect(merged.added).toEqual([]);
    expect(merged.items).toEqual([]);

    expect(normalizeResourceLimitItems([{
      id: 'legacy-item',
      name: 'legacy',
      requestCpu: '100m',
      limitCpu: '200m',
      requestMemory: '64Mi',
      limitMemory: '128Mi',
    }])[0]).toMatchObject({ cpuRequest: '100m', cpuLimit: '200m' });

    expect(parseCpuQuantity('').error).toBeTruthy();
    expect(parseCpuQuantity('.5').error).toBeTruthy();
    expect(parseCpuQuantity('1.').error).toBeTruthy();
    expect(parseMemoryQuantity('   ').error).toBeTruthy();
    expect(parseCpuQuantity('9'.repeat(400)).error).toBeTruthy();

    const codePointSpy = vi.spyOn(String.prototype, 'codePointAt').mockReturnValueOnce(undefined);
    try {
      expect(parseCpuQuantity('1').error).toBeTruthy();
    } finally {
      codePointSpy.mockRestore();
    }
  });
});
