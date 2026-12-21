import { describe, it, expect, vi } from 'vitest';
import * as resourceLimitItems from '@/features/workload/resourceLimitItems';
import {
  hasResourceLimitAttachedOrConnected,
  hasUsableHpaResources,
  getHpaResourceStatus,
  getActiveHpaMetrics,
} from '@/features/workload/resourceLimitHelpers';
import { Node, Edge } from '@xyflow/react';

describe('resourceLimitHelpers', () => {
  it('returns false when targetNode or targetNode.data is null/undefined', () => {
    expect(hasResourceLimitAttachedOrConnected(null, [], [])).toBe(false);
    expect(hasResourceLimitAttachedOrConnected(undefined, [], [])).toBe(false);
    expect(hasResourceLimitAttachedOrConnected({ id: 'n1', position: { x: 0, y: 0 }, data: null } as any, [], [])).toBe(false);
  });

  it('returns true when targetNode has attached resourceLimits array', () => {
    const node: Node = {
      id: 'dep-1',
      position: { x: 0, y: 0 },
      data: {
        resourceLimits: [{ id: 'rl-1', name: 'limit-1', cpuLimit: '500m' }],
      },
    };

    expect(hasResourceLimitAttachedOrConnected(node, [node], [])).toBe(true);
  });

  it('returns true when targetNode data has explicit limit/request properties', () => {
    const nodeCpuLimit: Node = { id: 'p1', position: { x: 0, y: 0 }, data: { cpuLimit: '1000m' } };
    const nodeCpuReq: Node = { id: 'p2', position: { x: 0, y: 0 }, data: { cpuRequest: '500m' } };
    const nodeMemLimit: Node = { id: 'p3', position: { x: 0, y: 0 }, data: { memoryLimit: '512Mi' } };
    const nodeMemReq: Node = { id: 'p4', position: { x: 0, y: 0 }, data: { memoryRequest: '256Mi' } };

    expect(hasResourceLimitAttachedOrConnected(nodeCpuLimit, [], [])).toBe(true);
    expect(hasResourceLimitAttachedOrConnected(nodeCpuReq, [], [])).toBe(true);
    expect(hasResourceLimitAttachedOrConnected(nodeMemLimit, [], [])).toBe(true);
    expect(hasResourceLimitAttachedOrConnected(nodeMemReq, [], [])).toBe(true);
  });

  it('returns true when targetNode is connected to a ResourceLimit node via an edge', () => {
    const resLimitNode: Node = { id: 'rl-node', type: 'ResourceLimit', position: { x: 0, y: 0 }, data: {} };
    const targetNode: Node = { id: 'dep-target', type: 'Deployment', position: { x: 0, y: 0 }, data: {} };
    const edge: Edge = { id: 'e1', source: 'rl-node', target: 'dep-target' };

    const nodes = [resLimitNode, targetNode];
    const edges = [edge];

    expect(hasResourceLimitAttachedOrConnected(targetNode, nodes, edges)).toBe(true);
  });

  it('returns false when targetNode has no attached or connected resource limits', () => {
    const otherNode: Node = { id: 'svc-node', type: 'Service', position: { x: 0, y: 0 }, data: {} };
    const targetNode: Node = { id: 'dep-target', type: 'Deployment', position: { x: 0, y: 0 }, data: {} };
    const edge: Edge = { id: 'e1', source: 'svc-node', target: 'dep-target' };

    const nodes = [otherNode, targetNode];
    const edges = [edge];

    expect(hasResourceLimitAttachedOrConnected(targetNode, nodes, edges)).toBe(false);
  });

  it('accepts CPU-only HPA resources without requiring memory requests or limits', () => {
    const library = [{
      id: 'rl-1',
      name: 'standard',
      cpuRequest: '250m',
      cpuLimit: '500m',
      memoryRequest: '256Mi',
      memoryLimit: '512Mi',
    }];

    expect(hasUsableHpaResources({ cpuRequest: '250m', memoryRequest: '256Mi' }, library)).toBe(true);
    expect(hasUsableHpaResources({ resourceLimitItemId: 'rl-1' }, library)).toBe(true);
    expect(hasUsableHpaResources({ cpuRequest: '250m' }, library, [{ targetCPU: 60 }])).toBe(true);
    expect(hasUsableHpaResources({ cpuRequest: '250m' }, library, [{ targetCPU: 60, targetMemory: 70 }])).toBe(false);
    expect(hasUsableHpaResources({ cpuLimit: 'invalid' }, library, [{ targetCPU: 60 }])).toBe(false);
  });

  it('uses the effective library item and overrides when validating requests', () => {
    const library = [{
      id: 'rl-1',
      name: 'standard',
      cpuRequest: '200m',
      cpuLimit: '400m',
    }];

    const status = getHpaResourceStatus(
      { resourceLimitItemId: 'rl-1', resourceLimitOverrides: { cpuRequest: '450m' } },
      library,
      [{ targetCPU: 60 }]
    );

    expect(status.valid).toBe(false);
    expect(status.invalid).toContain('cpu');
  });

  it('requires a request and rejects a request above its limit for active metrics', () => {
    expect(getHpaResourceStatus({ cpuLimit: '500m' }, [], [{ targetCPU: 60 }]).missing).toEqual(['cpu']);
    expect(getHpaResourceStatus({ cpuRequest: '600m', cpuLimit: '500m' }, [], [{ targetCPU: 60 }]).invalid)
      .toEqual(['cpu']);
    expect(getActiveHpaMetrics([{ targetCPU: 60, targetMemory: 70 }])).toEqual(['cpu', 'memory']);
    expect(getActiveHpaMetrics([{ targetCPU: 60 }])).toEqual(['cpu']);
  });

  it('flags a present-but-invalid request as invalid', () => {
    const status = getHpaResourceStatus({ cpuRequest: 'not-a-cpu' }, [], [{ targetCPU: 60 }]);
    expect(status.valid).toBe(false);
    expect(status.invalid).toEqual(['cpu']);
  });

  it('flags a present-but-invalid limit as invalid', () => {
    const status = getHpaResourceStatus(
      { cpuRequest: '500m', cpuLimit: 'not-a-cpu' },
      [],
      [{ targetCPU: 60 }]
    );
    expect(status.valid).toBe(false);
    expect(status.invalid).toEqual(['cpu']);
  });

  it('treats parser results without a value as zero when comparing request and limit', () => {
    const spy = vi.spyOn(resourceLimitItems, 'parseCpuQuantity').mockReturnValue({});

    try {
      // Neither parser result carries a value, so the comparison falls back to
      // 0 < 0 (false) and the resource pair stays valid.
      expect(
        getHpaResourceStatus({ cpuRequest: '500m', cpuLimit: '500m' }, [], [{ targetCPU: 60 }]).valid
      ).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });
});
